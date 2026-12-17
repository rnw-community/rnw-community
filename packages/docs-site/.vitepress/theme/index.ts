import DefaultTheme from 'vitepress/theme';
import { defineAsyncComponent } from 'vue';

import './style.css';

import type { Theme } from 'vitepress';

export default {
    extends: DefaultTheme,
    enhanceApp({ app }) {
        app.component(
            'PackageCatalog',
            defineAsyncComponent(() => import('./PackageCatalog.vue'))
        );
    },
} satisfies Theme;
