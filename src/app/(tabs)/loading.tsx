// Shown instantly while a tab's data loads (the bottom bar stays visible).
export default function Loading() {
  return (
    <div className="space-y-4 px-5 pt-6" aria-busy="true">
      <div className="skeleton h-8 w-40 rounded-lg" />
      <div className="skeleton h-12 rounded-2xl" />
      <div className="skeleton h-32 rounded-[22px]" />
      <div className="grid grid-cols-2 gap-3">
        <div className="skeleton aspect-square rounded-[20px]" />
        <div className="skeleton aspect-square rounded-[20px]" />
      </div>
    </div>
  );
}
