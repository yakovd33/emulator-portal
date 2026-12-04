window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };

if (window.tailwind) {
    tailwind.config = {
        darkMode: 'class',
        theme: {
            extend: {
                fontFamily: {
                    sans: ['Inter', 'sans-serif'],
                    mono: ['JetBrains Mono', 'Fira Code', 'ui-monospace', 'monospace']
                }
            }
        }
    };
}

const SiliconBench = {
    refreshIcons() {
        if (window.lucide) lucide.createIcons();
    },

    createToast(id, duration) {
        const element = document.getElementById(id);
        let timer;
        return function (message) {
            element.textContent = message;
            element.classList.replace('opacity-0', 'opacity-100');
            clearTimeout(timer);
            timer = setTimeout(() => element.classList.replace('opacity-100', 'opacity-0'), duration);
        };
    }
};

document.addEventListener('DOMContentLoaded', () => {
    for (const link of document.querySelectorAll('[data-brand-subtitle]')) {
        link.innerHTML = `
            <div class="w-9 h-9 rounded-xl bg-gradient-to-br from-sky-500 via-cyan-500 to-indigo-600 flex items-center justify-center shadow-lg shadow-sky-500/20 group-hover:scale-105 transition">
                <i data-lucide="cpu" class="w-5 h-5 text-white"></i>
            </div>
            <div>
                <div class="flex items-center gap-1.5">
                    <span class="text-base font-extrabold tracking-tight text-slate-100">SiliconBench</span>
                    <span class="hidden sm:inline-block px-1.5 py-0.5 text-[10px] font-mono font-semibold bg-sky-500/15 text-sky-400 border border-sky-500/30 rounded">PORTAL</span>
                </div>
                <p class="text-[11px] text-slate-400 leading-none hidden md:block"></p>
            </div>
        `;
        link.querySelector('p').textContent = link.dataset.brandSubtitle;
    }
    SiliconBench.refreshIcons();
});
