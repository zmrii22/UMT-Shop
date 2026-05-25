import { Account, Client, ID } from 'appwrite';

const endpoint = process.env.EXPO_PUBLIC_APPWRITE_ENDPOINT;
const projectId = process.env.EXPO_PUBLIC_APPWRITE_PROJECT_ID;

export const hasAppwriteConfig = Boolean(endpoint && projectId);

export const appwriteClient = new Client();

if (hasAppwriteConfig && endpoint && projectId) {
  appwriteClient.setEndpoint(endpoint).setProject(projectId);
}

export const account = hasAppwriteConfig ? new Account(appwriteClient) : null;

export const collectionIds = {
  databaseId: process.env.EXPO_PUBLIC_APPWRITE_DATABASE_ID ?? '',
  products: process.env.EXPO_PUBLIC_APPWRITE_PRODUCTS_COLLECTION_ID ?? '',
  messages: process.env.EXPO_PUBLIC_APPWRITE_MESSAGES_COLLECTION_ID ?? '',
  orders: process.env.EXPO_PUBLIC_APPWRITE_ORDERS_COLLECTION_ID ?? '',
};

export const createId = () => ID.unique();
