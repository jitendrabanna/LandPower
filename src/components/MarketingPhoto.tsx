import {useNearContent} from './useDeferredContent.ts';
export const marketingImage = (name: string, width = 800) => `/assets/land-power/${name}-${width}.webp`;

export function MarketingPhoto({ name, alt, hero = false }: { name: string; alt: string; hero?: boolean }) {
  const villa = name === 'villa';
  const near=useNearContent<HTMLImageElement>(hero);
  return <img ref={near.ref} src={near.active?marketingImage(name, hero ? (villa ? 1920 : 1400) : 800):undefined}
    srcSet={near.active?`${marketingImage(name, 480)} 480w, ${marketingImage(name)} 800w, ${villa?`${marketingImage(name,960)} 960w, `:''}${marketingImage(name, 1400)} 1400w${villa ? `, ${marketingImage(name,1920)} 1920w, ${marketingImage(name, 2752)} 2752w` : ''}`:undefined}
    sizes={hero ? (villa ? '(max-width: 900px) 920px, 100vw' : '100vw') : '(max-width: 600px) 100vw, (max-width: 900px) 50vw, 50vw'}
    width={villa ? 2752 : 1400} height={villa ? 1536 : 1050} alt={alt} loading={hero ? 'eager' : 'lazy'} fetchPriority={hero ? 'high' : 'auto'} decoding="async" />;
}
