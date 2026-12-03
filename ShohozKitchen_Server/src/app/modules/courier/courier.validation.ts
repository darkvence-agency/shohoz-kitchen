import { z } from 'zod';

// A key copied from the Steadfast panel: no spaces inside (ends are trimmed).
const key = (field: string) =>
    z.string({ required_error: `${field} is required`, invalid_type_error: `${field} is required` })
        .trim()
        .min(8, `${field} looks too short — copy it again from the Steadfast panel`)
        .max(200, `${field} is too long`)
        .regex(/^\S+$/, `${field} cannot contain spaces`);

// PUT /courier/settings
export const saveCourierSettingsValidation = z.object({
    body: z.object({
        apiKey: key('API key'),
        secretKey: key('Secret key'),
    }),
});
