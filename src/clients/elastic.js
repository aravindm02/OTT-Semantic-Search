import { Client } from '@elastic/elasticsearch';
import { config } from '../config.js';

export const es = new Client({ node: config.elastic.host, requestTimeout: 10000 });

export const isNotFound = err => err?.meta?.statusCode === 404;
