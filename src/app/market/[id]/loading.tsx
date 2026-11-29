export default function Loading() {
  return (
    <main className="mx-auto max-w-md" aria-busy="true">
      <div className="skeleton aspect-square" />
      <div className="space-y-3 px-5 pt-6"><div className="skeleton h-5 w-24 rounded-full" /><div className="skeleton h-8 w-3/4 rounded-lg" /><div className="skeleton h-24 rounded-xl" /></div>
    </main>
  );
}
