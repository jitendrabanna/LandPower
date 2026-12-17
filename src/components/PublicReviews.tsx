import { useEffect, useState, useSyncExternalStore } from 'react';
import { CUSTOMER_REVIEWS, type CustomerReview } from '../domain/customerReviews.ts';
import { createReviewRotation } from '../domain/reviewRotation.ts';
import { Icon } from './Icon.tsx';
import { usePublicText } from './usePublicText.ts';
import '../public-reviews.css';

function Portrait({ review }: { review: CustomerReview }) {
  return <img className="lp-review-portrait" src={review.portrait} style={{ objectPosition: review.portraitPosition }}
    alt="" width="120" height="120" loading="lazy" decoding="async" />;
}

export function PublicReviews() {
  return CUSTOMER_REVIEWS?.length ? <ReviewCarousel /> : null;
}

function ReviewCarousel() {
  const multiple = CUSTOMER_REVIEWS.length > 1;
  const t = usePublicText();
  const [rotation] = useState(() => createReviewRotation(CUSTOMER_REVIEWS.length));
  const selection = useSyncExternalStore(rotation.subscribe, rotation.getSnapshot, rotation.getSnapshot);
  useEffect(() => rotation.connect(document), [rotation]);
  const review = CUSTOMER_REVIEWS[selection.index];
  const announced = selection.announcementIndex === null ? null : CUSTOMER_REVIEWS[selection.announcementIndex];

  return <section id="reviews" tabIndex={-1} className="lp-reviews lp-container" aria-labelledby="lp-reviews-title">
    <header className="lp-reviews-heading">
      <p className="lp-eyebrow">{t('CUSTOMER REVIEWS')}</p>
      <h2 id="lp-reviews-title">{t('What Our Customers Say')}</h2>
      <p>{t('Real experiences from respected leaders, professionals, and homeowners who chose LAND POWER for their land and home investments.')}</p>
    </header>
    <div className={multiple ? 'lp-reviews-body' : undefined}>
      <article className="lp-review-card" aria-labelledby="lp-selected-review-title" aria-live="off" data-review-id={review.id}>
        <div className="lp-review-meta"><span className="lp-review-stars" role="img" aria-label={t('{rating} out of 5 stars', { rating: review.rating })}><span aria-hidden="true">★★★★★</span></span><span className="lp-review-badge">{t(review.badge)}</span></div>
        <h3 id="lp-selected-review-title">{t(review.title)}</h3>
        <blockquote>“{t(review.quote)}”</blockquote>
        <div className="lp-review-person"><Portrait review={review} /><div><p className="lp-review-name">{review.name}</p><p>{t(review.designation)}</p></div></div>
      </article>
      {multiple && <div className="lp-review-selectors" role="group" aria-label={t('Choose a customer review')}>
        {CUSTOMER_REVIEWS.map((item, index) => <button type="button" className="lp-review-selector" key={item.id}
          aria-pressed={selection.index === index} onClick={() => rotation.select(index)}>
          <Portrait review={item} /><span><span className="lp-review-name">{item.name}</span><span>{t(item.designation)}</span></span><span className="lp-review-indicator" aria-hidden="true" />
        </button>)}
      </div>}
    </div>
    {multiple && <div className="lp-reviews-controls">
      <div className="lp-review-dots" role="group" aria-label={t('Select a testimonial')}>
        {CUSTOMER_REVIEWS.map((item, index) => <button type="button" key={item.id} aria-label={t('Show review {number}: {name}', { number: index + 1, name: item.name })}
          aria-pressed={selection.index === index} onClick={() => rotation.select(index)}><span aria-hidden="true" /></button>)}
      </div>
      <div className="lp-review-arrows"><button type="button" aria-label={t('Previous testimonial')} onClick={rotation.previous}><Icon name="chevron" /></button><button type="button" aria-label={t('Next testimonial')} onClick={rotation.next}><Icon name="chevron" /></button></div>
    </div>}
    <span className="sr-only" role="status" aria-live="polite" aria-atomic="true">{announced ? t('Review {number} of {count}: {name}', { number: selection.announcementIndex! + 1, count: CUSTOMER_REVIEWS.length, name: announced.name }) : ''}</span>
  </section>;
}
