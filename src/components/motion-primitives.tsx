import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import {
  motion,
  useScroll,
  useSpring,
  useMotionValue,
  useMotionTemplate,
  type Variants,
} from 'framer-motion';

export const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export function useIsDesktopMotion() {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    const query = window.matchMedia('(min-width: 1024px) and (pointer: fine)');
    const update = () => setEnabled(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return enabled;
}

type MaskedRevealProps = {
  children: ReactNode;
  className?: string;
  delay?: number;
  as?: 'div' | 'span';
  style?: CSSProperties;
};

export function MaskedReveal({ children, className, delay = 0, as = 'div', style }: MaskedRevealProps) {
  const motionOk = useIsDesktopMotion();
  if (!motionOk) {
    const Tag = as === 'span' ? 'span' : 'div';
    return <Tag className={className} style={style}>{children}</Tag>;
  }
  const Tag = motion[as];
  return (
    <Tag
      className={className}
      style={style}
      initial={{ y: 30, opacity: 0 }}
      whileInView={{ y: 0, opacity: 1 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.85, ease: EASE, delay }}
    >
      {children}
    </Tag>
  );
}

export function StaggerGroup({
  children,
  className,
  delay = 0,
  step = 0.08,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
  step?: number;
}) {
  const motionOk = useIsDesktopMotion();
  const variants: Variants = {
    hidden: {},
    show: { transition: { staggerChildren: step, delayChildren: delay } },
  };
  if (!motionOk) return <div className={className}>{children}</div>;
  return (
    <motion.div
      className={className}
      variants={variants}
      initial="hidden"
      whileInView="show"
      viewport={{ once: true, amount: 0.15 }}
    >
      {children}
    </motion.div>
  );
}

export function StaggerItem({ children, className }: { children: ReactNode; className?: string }) {
  const motionOk = useIsDesktopMotion();
  const variants: Variants = {
    hidden: { y: 30, opacity: 0 },
    show: { y: 0, opacity: 1, transition: { duration: 0.8, ease: EASE } },
  };
  if (!motionOk) return <div className={className}>{children}</div>;
  return (
    <motion.div className={className} variants={variants} whileTap={{ scale: 0.97 }}>
      {children}
    </motion.div>
  );
}

type SpotlightProps = {
  children: ReactNode;
  className?: string;
};

export function SpotlightCard({ children, className = '' }: SpotlightProps) {
  const motionOk = useIsDesktopMotion();
  const ref = useRef<HTMLDivElement | null>(null);
  const glowX = useMotionValue(-400);
  const glowY = useMotionValue(-400);
  const glow = useMotionTemplate`radial-gradient(340px circle at ${glowX}px ${glowY}px, rgba(234,88,12,.22), transparent 68%)`;

  const onMouseMove = (event: React.MouseEvent) => {
    const node = ref.current;
    if (!node) return;
    const rect = node.getBoundingClientRect();
    glowX.set(event.clientX - rect.left);
    glowY.set(event.clientY - rect.top);
  };

  if (!motionOk) return <div className={`spotlight-card ${className}`}>{children}</div>;

  return (
    <motion.div
      ref={ref}
      className={`spotlight-card ${className}`}
      onMouseMove={onMouseMove}
      onMouseLeave={() => { glowX.set(-400); glowY.set(-400); }}
      whileTap={{ scale: 0.97 }}
    >
      <motion.span aria-hidden="true" className="spotlight-glow" style={{ background: glow }} />
      {children}
    </motion.div>
  );
}

export function ScrollProgress() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 120, damping: 26, mass: 0.4 });
  return (
    <motion.div
      className="scroll-progress"
      style={{ scaleX }}
      aria-hidden="true"
    />
  );
}

export function ParallaxImage({ children, className }: { children: ReactNode; className?: string }) {
  const motionOk = useIsDesktopMotion();
  if (!motionOk) return <div className={className}>{children}</div>;
  return (
    <motion.div
      className={className}
      initial={{ scale: 1.06 }}
      whileInView={{ scale: 1 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 1.4, ease: EASE }}
      style={{ willChange: 'transform' }}
    >
      {children}
    </motion.div>
  );
}
