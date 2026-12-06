create or replace function public.ernesto_rag_admin_summary(p_since timestamptz, p_include_documents boolean default true)
returns jsonb language sql stable security invoker set search_path = ''
as $$
with base as materialized (
  select user_email,rag_used,top_similarity,created_at,sources
  from public.ernesto_rag_usage_events where created_at >= p_since
), totals as (
  select count(*) as responses,
    count(*) filter(where rag_used>0) as responses_with_rag,
    count(*) filter(where coalesce(rag_used,0)=0 or coalesce(top_similarity,0)<0.35) as low_rag_count,
    avg(top_similarity) filter(where rag_used>0) as avg_top_similarity from base
), users as (
  select coalesce(lower(trim(user_email)),'') as email,
    count(*) as questions,
    count(*) filter(where coalesce(rag_used,0)=0) as without_rag,
    count(*) filter(where coalesce(rag_used,0)=0 or coalesce(top_similarity,0)<0.35) as low,
    max(created_at) as last from base group by 1
), docs as (
  select max(d.title) as title,max(d.source) as source,count(*) as count
  from base b cross join lateral (
    select distinct on (coalesce(nullif(s->>'document_id',''),nullif(s->>'title','')))
      coalesce(nullif(s->>'document_id',''),nullif(s->>'title','')) as key,
      coalesce(nullif(s->>'title',''),'Document EPPPN') as title,
      coalesce(nullif(s->>'source',''),'EPPPN') as source
    from jsonb_array_elements(case when jsonb_typeof(b.sources)='array' then b.sources else '[]'::jsonb end) s
    where p_include_documents and coalesce(nullif(s->>'document_id',''),nullif(s->>'title','')) is not null
    order by coalesce(nullif(s->>'document_id',''),nullif(s->>'title','')),s->>'title',s->>'source'
  ) d group by d.key order by count(*) desc,d.key limit 8
)
select jsonb_build_object(
  'responses',t.responses,'responses_with_rag',t.responses_with_rag,
  'low_rag_count',t.low_rag_count,
  'retrieval_rate',case when t.responses>0 then t.responses_with_rag::numeric/t.responses else 0 end,
  'avg_top_similarity',t.avg_top_similarity,
  'users',coalesce((select jsonb_agg(to_jsonb(u) order by u.questions desc,u.email) from users u),'[]'::jsonb),
  'top_documents',coalesce((select jsonb_agg(to_jsonb(d) order by d.count desc,d.title) from docs d),'[]'::jsonb)
) from totals t;
$$;
revoke all on function public.ernesto_rag_admin_summary(timestamptz,boolean) from public,anon,authenticated;
grant execute on function public.ernesto_rag_admin_summary(timestamptz,boolean) to service_role;
