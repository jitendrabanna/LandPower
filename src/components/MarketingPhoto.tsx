export const marketingImage = (name: string, width = 800) => `/assets/land-power/${name}-${width}.webp`;

export function MarketingPhoto({ name, alt, hero = false }: { name: string; alt: string; hero?: boolean }) {
  const villa = name === 'villa';
  return <img src={marketingImage(name, hero ? (villa ? 2752 : 1400) : 800)}
    srcSet={`${marketingImage(name, 480)} 480w, ${marketingImage(name)} 800w, ${marketingImage(name, 1400)} 1400w${villa ? `, ${marketingImage(name, 2752)} 2752w` : ''}`}
    sizes={hero ? (villa ? '(max-width: 900px) 920px, 100vw' : '100vw') : '(max-width: 600px) 100vw, (max-width: 900px) 50vw, 50vw'}
    width={villa ? 2752 : 1400} height={villa ? 1536 : 1050} alt={alt} loading={hero ? 'eager' : 'lazy'} fetchPriority={hero ? 'high' : 'auto'} decoding="async" />;
}
