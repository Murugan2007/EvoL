export default function Loading() {
  return (
    <div className="space-y-3" aria-busy="true">
      <div className="skeleton h-7 w-48 rounded-lg" />
      <div className="skeleton h-20 rounded-2xl" />
      <div className="skeleton h-20 rounded-2xl" />
      <div className="skeleton h-20 rounded-2xl" />
    </div>
  );
}
