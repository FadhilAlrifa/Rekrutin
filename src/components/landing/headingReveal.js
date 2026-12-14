import gsap from 'gsap';

function shouldUseCalmMotion() {
  if (typeof window === 'undefined') return false;
  return (
    window.innerWidth < 768 ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

export function animateMaskedWordsOnScroll(triggerEl, target = '.section-heading-word') {
  if (!triggerEl) return null;

  if (shouldUseCalmMotion()) {
    return gsap.fromTo(
      target,
      { y: 10, opacity: 0 },
      {
        y: 0,
        opacity: 1,
        duration: 0.35,
        stagger: 0.025,
        ease: 'power2.out',
        scrollTrigger: {
          trigger: triggerEl,
          start: 'top 92%',
          once: true
        }
      }
    );
  }

  return gsap.fromTo(
    target,
    {
      yPercent: 110,
      rotate: 2,
      skewY: 2,
      opacity: 0
    },
    {
      yPercent: 0,
      rotate: 0,
      skewY: 0,
      opacity: 1,
      duration: 0.9,
      stagger: 0.065,
      ease: 'power3.out',
      scrollTrigger: {
        trigger: triggerEl,
        start: 'top 85%',
        once: true
      }
    }
  );
}

export function animateSlideUpOnScroll(
  target,
  triggerEl,
  { y = 35, duration = 0.85, stagger = 0.08, delay = 0 } = {}
) {
  if (!triggerEl) return null;
  const calm = shouldUseCalmMotion();

  return gsap.fromTo(
    target,
    { y: calm ? 12 : y, opacity: 0 },
    {
      y: 0,
      opacity: 1,
      duration: calm ? 0.35 : duration,
      stagger: calm ? Math.min(stagger, 0.04) : stagger,
      delay: calm ? 0 : delay,
      ease: calm ? 'power2.out' : 'power3.out',
      scrollTrigger: {
        trigger: triggerEl,
        start: calm ? 'top 94%' : 'top 85%',
        once: true
      }
    }
  );
}

export function animateZoomSlideUpOnScroll(
  target,
  triggerEl,
  { y = 30, scale = 0.97, duration = 0.9, stagger = 0.08, delay = 0 } = {}
) {
  if (!triggerEl) return null;
  const calm = shouldUseCalmMotion();

  return gsap.fromTo(
    target,
    { y: calm ? 12 : y, scale: calm ? 1 : scale, opacity: 0 },
    {
      y: 0,
      scale: 1,
      opacity: 1,
      duration: calm ? 0.35 : duration,
      stagger: calm ? Math.min(stagger, 0.04) : stagger,
      delay: calm ? 0 : delay,
      ease: calm ? 'power2.out' : 'power3.out',
      scrollTrigger: {
        trigger: triggerEl,
        start: calm ? 'top 94%' : 'top 85%',
        once: true
      }
    }
  );
}
