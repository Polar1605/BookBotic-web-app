import Image from "next/image";
import Link from "next/link";

export default function Brand() {
  return (
    <Link
      href="/"
      className="flex items-center gap-[10px] font-display text-[20px] font-bold tracking-[-0.02em] text-ink"
    >
      <Image src="/robot-mark.png" alt="" width={27} height={36} loading="eager" className="h-[36px] w-[27px]" />
      <span>BookBotics</span>
    </Link>
  );
}
