import Link from "next/link";

export function Logo({ className = "" }: { className?: string }) {
  return (
    <Link href="/" aria-label="ZENTRO home" className={`flex items-center gap-2 ${className}`}>
      <span className="grid size-9 place-items-center rounded-xl bg-primary text-lg font-extrabold text-primary-foreground">
        Z
      </span>
      <span className="text-xl font-extrabold tracking-tight text-foreground">
        ZENTRO
      </span>
    </Link>
  );
}
