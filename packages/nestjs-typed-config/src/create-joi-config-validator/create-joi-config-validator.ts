import { isDefined } from '@rnw-community/shared';

import type Joi from 'joi';

export const createJoiConfigValidator =
    <C>(validationSchema: Joi.ObjectSchema<C>) =>
    (config: Record<string, unknown>): C => {
        const result = validationSchema.validate(config, { abortEarly: false, allowUnknown: true });

        if (isDefined(result.error)) {
            throw new Error(`Config validation error: ${result.error.message}`);
        }

        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Joi types the validated value as any; the schema guarantees shape C
        return result.value as C;
    };
