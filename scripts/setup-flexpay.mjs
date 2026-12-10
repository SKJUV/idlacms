#!/usr/bin/env node
import { Client, Databases } from 'node-appwrite';
import dotenv from 'dotenv';

dotenv.config();

const endpoint = process.env.VITE_APPWRITE_ENDPOINT;
const projectId = process.env.VITE_APPWRITE_PROJECT_ID;
const apiKey = process.env.APPWRITE_API_KEY;
const databaseId = process.env.VITE_APPWRITE_DATABASE_ID || 'idla_cms';

if (!endpoint || !projectId || !apiKey) {
  console.error('Set VITE_APPWRITE_ENDPOINT, VITE_APPWRITE_PROJECT_ID and APPWRITE_API_KEY before provisioning Flex-Pay.');
  process.exit(1);
}

const databases = new Databases(
  new Client().setEndpoint(endpoint).setProject(projectId).setKey(apiKey),
);
const applicationsId = process.env.VITE_APPWRITE_COLLECTION_FLEXPAY_APPLICATIONS || 'flexpay_applications';
const paymentsId = process.env.VITE_APPWRITE_COLLECTION_FLEXPAY_PAYMENTS || 'flexpay_payments';
const notificationsId = process.env.VITE_APPWRITE_COLLECTION_FLEXPAY_NOTIFICATIONS || 'flexpay_notifications';

// Check each schema object before creating it so provisioning can be safely rerun.
async function ensureCollection(id, name) {
  try {
    await databases.getCollection(databaseId, id);
  } catch (error) {
    if (error.code !== 404) throw error;
    await databases.createCollection(databaseId, id, name, [], true);
    console.log(`Created collection ${id}`);
  }
}

async function ensureAttribute(collectionId, key, type, options) {
  try {
    await databases.getAttribute(databaseId, collectionId, key);
    return;
  } catch (error) {
    if (error.code !== 404) throw error;
  }
  await databases[type](databaseId, collectionId, key, ...options);
  console.log(`Created ${collectionId}.${key}`);
}

async function ensureIndex(collectionId, key, attributes) {
  try {
    await databases.getIndex(databaseId, collectionId, key);
    return;
  } catch (error) {
    if (error.code !== 404) throw error;
  }
  await databases.createIndex(databaseId, collectionId, key, 'key', attributes);
  console.log(`Created index ${collectionId}.${key}`);
}

await ensureCollection(applicationsId, 'Flex-Pay applications');
await ensureCollection(paymentsId, 'Flex-Pay payments');
await ensureCollection(notificationsId, 'Flex-Pay notifications');

const applicationAttributes = [
  ['name', 'createStringAttribute', [255, true]],
  ['email', 'createStringAttribute', [255, true]],
  ['phone', 'createStringAttribute', [80, true]],
  ['address', 'createStringAttribute', [1000, true]],
  ['country', 'createStringAttribute', [120, true]],
  ['programId', 'createStringAttribute', [128, false]],
  ['programTitle', 'createStringAttribute', [255, true]],
  ['programPriceText', 'createStringAttribute', [500, false]],
  ['currentStudyLevel', 'createStringAttribute', [128, true]],
  ['academicYear', 'createStringAttribute', [32, false]],
  ['requestedAmount', 'createFloatAttribute', [false]],
  ['programTuitionAmount', 'createFloatAttribute', [false]],
  ['status', 'createStringAttribute', [20, true]],
  ['adminNotes', 'createStringAttribute', [2000, false]],
  ['fundedAmount', 'createFloatAttribute', [false]],
  ['repaymentAmount', 'createFloatAttribute', [false]],
  ['repaymentStartDate', 'createStringAttribute', [10, false]],
  ['repaymentEndDate', 'createStringAttribute', [10, false]],
  ['createdAt', 'createDatetimeAttribute', [true]],
  ['updatedAt', 'createDatetimeAttribute', [true]],
];
for (const [key, type, options] of applicationAttributes) {
  await ensureAttribute(applicationsId, key, type, options);
}

const paymentAttributes = [
  ['applicationId', 'createStringAttribute', [128, true]],
  ['studentEmail', 'createStringAttribute', [255, true]],
  ['amount', 'createFloatAttribute', [true]],
  ['paymentDate', 'createDatetimeAttribute', [true]],
  ['reference', 'createStringAttribute', [255, false]],
  ['status', 'createStringAttribute', [20, true]],
  ['adminNote', 'createStringAttribute', [1000, false]],
  ['createdAt', 'createDatetimeAttribute', [true]],
  ['reviewedAt', 'createStringAttribute', [40, false]],
];
for (const [key, type, options] of paymentAttributes) {
  await ensureAttribute(paymentsId, key, type, options);
}

const notificationAttributes = [
  ['applicationId', 'createStringAttribute', [128, true]],
  ['studentEmail', 'createStringAttribute', [255, true]],
  ['title', 'createStringAttribute', [255, true]],
  ['message', 'createStringAttribute', [2000, true]],
  ['type', 'createStringAttribute', [40, true]],
  ['createdAt', 'createDatetimeAttribute', [true]],
  ['createdBy', 'createStringAttribute', [255, false]],
];
for (const [key, type, options] of notificationAttributes) {
  await ensureAttribute(notificationsId, key, type, options);
}

await new Promise((resolve) => setTimeout(resolve, 1500));
await ensureIndex(applicationsId, 'flexpay_email_idx', ['email']);
await ensureIndex(applicationsId, 'flexpay_status_idx', ['status']);
await ensureIndex(paymentsId, 'flexpay_application_idx', ['applicationId']);
await ensureIndex(paymentsId, 'flexpay_payment_status_idx', ['status']);
await ensureIndex(notificationsId, 'flexpay_notification_application_idx', ['applicationId']);
await ensureIndex(notificationsId, 'flexpay_notification_email_idx', ['studentEmail']);

console.log(`Flex-Pay schema ready in Appwrite database "${databaseId}".`);
console.log(`Collections: ${applicationsId}, ${paymentsId}, ${notificationsId}.`);
console.log('Collections are private; the Flex-Pay API mediates student and administrator access.');
