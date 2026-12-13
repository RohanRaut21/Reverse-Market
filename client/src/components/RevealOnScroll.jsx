import { useEffect, useRef, useState } from 'react';

/**
 * Reveals children with a smooth CSS transition when scrolled into the viewport.
 */
const RevealOnScroll = ({
  children,
  variant = 'fade-up',
  delay = 0,
  threshold = 0.12,
  once = true,
  className = '',
  as: Tag = 'div',
}) => {
  const ref = useRef(null);
  const [isVisible, setIsVisible] = useState(() => {
    if (typeof window === 'undefined') return true;
    return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  });

  useEffect(() => {
    if (isVisible && once) return;
    const node = ref.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setIsVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setIsVisible(true);
          if (once) observer.unobserve(node);
        } else if (!once) {
          setIsVisible(false);
        }
      },
      {
        threshold,
        rootMargin: '0px 0px -48px 0px',
      }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [threshold, once, isVisible]);

  return (
    <Tag
      ref={ref}
      style={{ transitionDelay: `${delay}ms` }}
      className={`reveal-base reveal-${variant} ${isVisible ? 'reveal-visible' : ''} ${className}`}
    >
      {children}
    </Tag>
  );
};

export default RevealOnScroll;
