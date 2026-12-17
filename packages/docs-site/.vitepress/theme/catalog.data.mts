import { catalog } from '../catalog.mts';

export declare const data: typeof catalog.categories;

export default {
    load: () => catalog.categories,
};
