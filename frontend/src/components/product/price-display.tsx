import { formatMoney, discountPercent } from "@/lib/format";

export function PriceDisplay({
  price,
  compareAtPrice,
  size = "md",
}: {
  price: string;
  compareAtPrice?: string | null;
  size?: "md" | "lg";
}) {
  const discount = discountPercent(price, compareAtPrice);
  return (
    <div className="flex flex-wrap items-baseline gap-x-2">
      <span className={`font-bold text-primary ${size === "lg" ? "text-3xl" : "text-lg"}`}>
        {formatMoney(price)}
      </span>
      {discount > 0 && compareAtPrice && (
        <>
          <span className="text-sm text-muted-foreground line-through">
            {formatMoney(compareAtPrice)}
          </span>
          <span className="text-xs font-semibold text-emerald-600">-{discount}%</span>
        </>
      )}
    </div>
  );
}
