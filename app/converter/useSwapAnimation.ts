'use client';

import { useRef } from 'react';

export function useSwapAnimation() {
    const card = useRef<HTMLElement>(null);
    const animation = useRef<Animation>(null);

    function animateSwap() {
        animation.current?.cancel();
        if (!card.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        animation.current = card.current.animate(
            [{ opacity: 0.75, transform: 'translateY(4px)' }, { opacity: 1, transform: 'translateY(0)' }],
            { duration: 220, easing: 'ease-out' }
        );
    }

    return { card, animateSwap };
}
