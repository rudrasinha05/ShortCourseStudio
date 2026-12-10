export default function Loading(){
 return <div className="wrap loading-workspace" role="status" aria-label="Loading page" aria-busy="true"><span className="sr-only">Loading your workspace…</span><div className="skeleton skeleton-title"/><div className="loading-grid"><div className="skeleton skeleton-navigation"/><div><div className="skeleton skeleton-heading"/><div className="loading-cards">{[1,2,3].map(i=><div key={i} className="skeleton skeleton-card"/>)}</div><div className="skeleton skeleton-panel"/></div></div></div>;
}
