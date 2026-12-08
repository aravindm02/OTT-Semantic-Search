import { Kafka, logLevel } from 'kafkajs';
import { config } from '../config.js';

export const kafka = new Kafka({
	clientId: 'ott-semantic-search-poc',
	brokers: config.kafka.brokers,
	logLevel: logLevel.ERROR
});

let producer;

export const getProducer = async () => {
	if (producer) return producer;
	producer = kafka.producer({ allowAutoTopicCreation: true });
	await producer.connect();
	return producer;
};

export const closeProducer = async () => {
	if (producer) await producer.disconnect();
	producer = undefined;
};
