/** Marca de AndesClip: una cordillera dentro de un cuadrado redondeado. */
export default function LogoMarca({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <defs><linearGradient id="lm-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#38d6e9" /><stop offset="1" stopColor="#0f6f98" /></linearGradient></defs>
      <rect width="32" height="32" rx="9" fill="url(#lm-g)" />
      <path d="M4 24 11.5 11.5l4.2 6.3 3-4.3L28 24z" fill="#fff" />
      <path d="m11.5 11.5 2.3 3.8-1.9 1.2-1.5-1.3-1.4 1.2z" fill="#0F2B4C" fillOpacity=".18" />
    </svg>
  );
}
