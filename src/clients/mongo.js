import { MongoClient } from 'mongodb';
import { config } from '../config.js';

let client;
let db;

export const getDb = async () => {
	if (db) return db;
	client = new MongoClient(config.mongoUri, { serverSelectionTimeoutMS: 5000 });
	await client.connect();
	db = client.db();
	return db;
};

/** The OTT platform's source-of-truth collection name. */
export const contentCollection = async () => (await getDb()).collection('master_detail');

export const closeMongo = async () => {
	if (client) await client.close();
	client = undefined;
	db = undefined;
};
