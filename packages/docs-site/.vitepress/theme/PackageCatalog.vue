<script setup lang="ts">
import { withBase } from 'vitepress';

import { data } from './catalog.data.mts';
</script>

<template>
    <main class="catalog">
        <section v-for="category in data" :key="category.title">
            <h2>{{ category.title }}</h2>
            <div class="packages">
                <a v-for="item in category.items" :key="item.dir" :href="withBase(item.link)">
                    <h3>{{ item.dir }}</h3>
                    <p>{{ item.text }}</p>
                    <span>
                        <img
                            :src="`https://img.shields.io/npm/v/${item.name}`"
                            alt="npm version"
                            height="20"
                            loading="lazy"
                        />
                        <img
                            :src="`https://img.shields.io/npm/dm/${item.name}`"
                            alt="Monthly downloads"
                            height="20"
                            loading="lazy"
                        />
                    </span>
                </a>
            </div>
        </section>
    </main>
</template>

<style scoped>
.packages {
    display: grid;
    gap: 16px;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 300px), 1fr));
}

.packages a {
    display: flex;
    text-decoration: none;
    font-weight: 400;
    flex-direction: column;
    padding: 24px;
    border-radius: 12px;
    border: 1px solid var(--vp-c-divider);
    transition: border-color 0.2s;
}

a:hover,
a:focus-visible {
    border-color: var(--vp-c-brand-1);
}

.packages h3 {
    margin: 0;
    color: var(--vp-c-brand-1);
    overflow-wrap: anywhere;
    font-size: 18px;
}

.packages p {
    line-height: 1.6;
    margin: 8px 0 24px;
    font-size: 15px;
    color: var(--vp-c-text-2);
}

span {
    display: flex;
    flex-wrap: wrap;
    margin-top: auto;
    gap: 8px;
}

img {
    height: 20px;
}
</style>
