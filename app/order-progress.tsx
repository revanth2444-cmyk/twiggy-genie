const stages=['PLACED','ACCEPTED','PREPARING','OUT_FOR_DELIVERY','DELIVERED'];
export default function OrderProgress({status}: {status:string}) {
  if(status==='CANCELLED') return <p className="muted">This order was cancelled.</p>;
  const current=stages.indexOf(status);
  return <ol className="order-progress" aria-label="Order progress">
    {stages.map((stage,i)=><li key={stage} className={i<=current?'reached':''} aria-current={i===current?'step':undefined}>
      <span className="progress-dot">{i<=current?'✓':i+1}</span>{stage.replaceAll('_',' ')}
    </li>)}
  </ol>;
}
