import { memo, useId, useState } from "react";
import { automaticColor, drawing, publicArt, type ProductArt } from "@/lib/product-art";

type Props = {
  product: { id: string; name: string; art?: ProductArt };
  kind: "box" | "mix" | "single";
};
export const ProductPicture = memo(function ProductPicture({ product, kind }: Props) {
  const id = useId();
  const [failed, setFailed] = useState("");
  const art = publicArt(product.art).art;
  const image = art?.[kind === "box" ? "box" : "unit"];
  if (image && failed !== image)
    return (
      <img
        alt=""
        loading="lazy"
        decoding="async"
        src={"/api/public/catalogo/" + image}
        onError={() => setFailed(image)}
      />
    );
  const color = art?.color ?? automaticColor(product.id);
  const shape = drawing(product.name, kind);
  const fill = (suffix: string) => "url(#" + id + suffix + ")";
  return (
    <svg
      aria-hidden="true"
      data-art={shape}
      viewBox="0 0 180 138"
      fill="white"
      stroke="#35464a"
      strokeWidth="1.1"
      strokeLinejoin="round"
    >
      <defs>
        <linearGradient id={id + "glass"}>
          {["#c0d5e0", "#f0fafc", "#c9d9e3", "#fff", "#f8fdff", "#d3e4ec", "#a2bac9"].map(
            (c, i) => (
              <stop key={i} offset={i / 6} stopColor={c} />
            ),
          )}
        </linearGradient>
        <linearGradient id={id + "cap"}>
          <stop stopColor="#162e39" stopOpacity=".18" />
          <stop offset=".22" stopColor="#fff" stopOpacity=".48" />
          <stop offset=".5" stopColor="#fff" stopOpacity="0" />
          <stop offset=".86" stopColor="#193346" stopOpacity=".12" />
          <stop offset="1" stopColor="#122938" stopOpacity=".3" />
        </linearGradient>
        <linearGradient id={id + "paper"} x2="0" y2="1">
          <stop stopColor="#fff" />
          <stop offset="1" stopColor="#e1e6ed" />
        </linearGradient>
        <g id={id + "mini"}>
          <path d="M-8 0v9q-2 2-2 6v27h20V15q0-4-2-6V0Z" fill={fill("glass")} />
          <path d="M-7 7v4l-2 5v16" stroke="#fff" strokeWidth="2" fill="none" />
          <path d="M-10 0v8c0 5 20 5 20 0V0" fill={color} />
          <path d="M-10 0v8c0 5 20 5 20 0V0" fill={fill("cap")} stroke="none" />
          <ellipse rx="10" ry="4.3" fill={color} />
          <ellipse rx="9.3" ry="3.7" fill="white" fillOpacity=".28" stroke="none" />
        </g>
      </defs>
      {shape === "box" && (
        <>
          <path d="M3 102 55 134 175 104 117 82Z" stroke="none" fill="#153537" opacity=".11" />
          <path d="M11 61 14 20 126 4 123 34Z" fill={fill("paper")} />
          <path d="m14 20 11 7 96-16 5-7Z" fill="white" />
          <path d="m11 61 14-34 96-16 2 23Z" fill="#edecef" stroke="#bbc1ca" />
          <path d="m11 61 112-27 45 23-112 27Z" fill="#aab3bc" />
          {Array.from({ length: 10 }, (_, i) => (
            <use
              key={i}
              href={"#" + id + "mini"}
              x={31 + (i % 5) * 21.6 + (i >= 5 ? 21 : 0)}
              y={45 - (i % 5) * 5.25 + (i >= 5 ? 12 : 0)}
            />
          ))}
          <path d="M11 61 56 84v43L11 102Z" fill="#e0e3e8" />
          <path d="M56 84 168 57v43L56 127Z" fill={fill("paper")} />
          <path d="M12 86 56 110 167 83v9L56 119 12 95Z" fill={color} stroke="none" />
          <path d="M12 86 56 110v9L12 95Z" fill="#142f41" opacity=".21" stroke="none" />
          <path d="M56 84 168 57M56 84 11 61" strokeWidth="3.5" stroke="#fbfcff" />
          <path d="M56 84 168 57M56 84 11 61" stroke="#78848c" strokeWidth=".7" />
        </>
      )}
      {shape === "vial" && (
        <>
          <ellipse cx="94" cy="123" rx="47" ry="8" fill="#13343e" stroke="none" opacity=".12" />
          <path
            d="M68 34v12c0 7-10 8-10 19v50c0 15 64 15 64 0V65c0-11-10-12-10-19V34Z"
            fill={fill("glass")}
          />
          <path d="M64 111c8 6 44 6 52 0v4c-4 8-48 8-52 0Z" fill="#a3c0d6" stroke="none" />
          <path d="M60 66q30 7 60 0v41q-30 10-60 0Z" fill="#fcfdff" stroke="none" />
          <path d="M60 92q30 9 60 0v10q-30 9-60 0Z" fill={color} stroke="none" />
          <path d="M70 40q20 6 40 0v7q-20 5-40 0Z" fill="#637989" opacity=".65" stroke="none" />
          <path d="M61 18v17c0 11 58 11 58 0V18" fill={color} />
          <path d="M61 18v17c0 11 58 11 58 0V18" fill={fill("cap")} stroke="none" />
          <ellipse cx="90" cy="18" rx="29" ry="8.5" fill={color} />
          <ellipse cx="90" cy="18" rx="27" ry="7" fill="white" fillOpacity=".3" stroke="white" />
          <path
            d="M78 45c0 10-11 8-11 23v45"
            stroke="white"
            opacity=".65"
            fill="none"
            strokeWidth="5"
            strokeLinecap="round"
          />
          <path d="M112 63v48" stroke="#7193a8" strokeWidth="5" opacity=".13" />
        </>
      )}
      {shape === "pen" && (
        <>
          <ellipse cx="90" cy="108" rx="66" ry="6" fill="#17383f" opacity=".09" stroke="none" />
          <g transform="rotate(-26 90 69)">
            <rect x="9" y="52" width="163" height="34" rx="15" fill={color} />
            <rect x="16" y="52" width="145" height="34" rx="11" fill={fill("paper")} />
            <path d="M98 52v34h8V52Z" fill={color} />
            <rect x="51" y="62" width="32" height="12" rx="6" fill={color} />
            <rect x="111" y="50" width="44" height="6" rx="3" fill={color} />
            <ellipse cx="14" cy="69" rx="6" ry="14" fill={color} />
            <path d="M24 57h68" stroke="white" strokeWidth="4" />
          </g>
        </>
      )}
      {shape === "parcel" && (
        <>
          <ellipse cx="91" cy="118" rx="57" ry="9" fill="#153537" opacity=".1" stroke="none" />
          <path d="M38 33 104 16 142 32 74 51Z" fill="#fffeff" />
          <path d="M38 33 74 51v72L38 103Z" fill="#dae0e4" />
          <path d="M74 51 142 32v72l-68 19Z" fill={fill("paper")} />
          <path d="M39 77 74 96 141 77v14l-67 19-35-19Z" stroke="none" fill={color} />
          <path d="m93 63 29-8m-29 15 20-6" stroke="#aab4bb" strokeWidth="3" />
        </>
      )}
    </svg>
  );
});
