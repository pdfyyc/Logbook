import mark from "../../assets/wingroster-mark.png"

/** The WingRoster wing. The name always sits next to it or is on the page. */
export function BrandMark({ className = "h-5" }: { className?: string }) {
  return <img src={mark} alt="" width={458} height={172} className={`w-auto shrink-0 ${className}`} />
}
