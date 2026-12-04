import { defineParams } from '@sveltejs/kit/params';
import { params as rime } from './+rime.generated/params.ts';

export const params = defineParams({ ...rime });
