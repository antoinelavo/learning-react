import logos from '@/data/university-logos.json';

// Logo files come from scripts/fetch-university-logos.mjs. A university without
// one shows its first letter.
export default function UniversityLogo({ name }) {
  const file = logos[name]?.file;
  return (
    <span
      className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-gray-200 bg-white"
      aria-hidden="true"
    >
      {file ? (
        <img
          src={`/logos/universities/${file}`}
          alt=""
          width={40}
          height={40}
          loading="lazy"
          decoding="async"
          className="max-h-10 max-w-10 object-contain"
        />
      ) : (
        <span className="text-base font-bold text-gray-400">{Array.from(name)[0]}</span>
      )}
    </span>
  );
}
