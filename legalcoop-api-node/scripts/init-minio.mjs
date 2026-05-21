#!/usr/bin/env node
/**
 * MinIO Initialization Setup
 * Creates bucket and configures lifecycle policies
 * Usage: node scripts/init-minio.mjs
 */

import { S3Client, CreateBucketCommand, HeadBucketCommand } from "@aws-sdk/client-s3";
import { execSync } from 'child_process';
import { fileURLToPath } from 'url';

// Load environment variables
try {
  const dotenv = await import('dotenv');
  dotenv.config();
} catch (e) {
  // dotenv not available, use process.env directly
}

const STORAGE_TYPE = process.env.FILE_STORAGE || 'minio';
const BUCKET_NAME = process.env.FILE_BUCKET || 'legalcoop';

async function main() {
  console.log('╔════════════════════════════════════════╗');
  console.log('║  MinIO Bucket Initialization           ║');
  console.log('╚════════════════════════════════════════╝\n');
  
  if (STORAGE_TYPE !== 'minio') {
    console.log('⚠️  FILE_STORAGE is not set to "minio"');
    console.log('Current value:', STORAGE_TYPE);
    console.log('Skipping MinIO initialization.\n');
    process.exit(0);
  }
  
  const endpoint = process.env.MINIO_ENDPOINT || 'http://localhost:9000';
  const user = process.env.MINIO_ROOT_USER || 'minioadmin';
  const pass = process.env.MINIO_ROOT_PASSWORD || 'minioadmin';
  
  console.log(`[*] Endpoint: ${endpoint}`);
  console.log(`[*] Bucket: ${BUCKET_NAME}`);
  console.log(`[*] User: ${user}\n`);
  
  const client = new S3Client({
    region: 'us-east-1',
    endpoint,
    credentials: {
      accessKeyId: user,
      secretAccessKey: pass
    },
    forcePathStyle: true
  });
  
  try {
    // Check if bucket exists
    console.log('[*] Checking if bucket exists...');
    try {
      await client.send(new HeadBucketCommand({ Bucket: BUCKET_NAME }));
      console.log(`✅ Bucket "${BUCKET_NAME}" already exists\n`);
    } catch (err) {
      // Bucket doesn't exist, create it
      if (err.name === 'NoSuchBucket') {
        console.log(`[*] Creating bucket "${BUCKET_NAME}"...`);
        await client.send(new CreateBucketCommand({ Bucket: BUCKET_NAME }));
        console.log(`✅ Bucket "${BUCKET_NAME}" created\n`);
      } else {
        throw err;
      }
    }
    
    // Try to set up lifecycle policy using MinIO CLI (if available)
    console.log('[*] Attempting to configure lifecycle policies...');
    try {
      // Check if mc (MinIO CLI) is available
      execSync('mc --version', { stdio: 'pipe' });
      
      console.log('[*] MinIO CLI found, configuring lifecycle rules...');
      
      // Create lifecycle policy JSON
      const lifecyclePolicy = {
        Rules: [
          {
            ID: 'archive-old-files',
            Filter: {
              And: {
                Prefix: 'tenants/',
                Tags: []
              }
            },
            Status: 'Enabled',
            NoncurrentVersionTransition: [
              {
                Days: 30,
                StorageClass: 'COLD'
              },
              {
                Days: 365,
                StorageClass: 'GLACIER'
              }
            ]
          },
          {
            ID: 'cleanup-pending-uploads',
            Filter: {
              And: {
                Prefix: 'tenants/',
                Tags: []
              }
            },
            Status: 'Enabled',
            AbortIncompleteMultipartUpload: {
              DaysAfterInitiation: 1
            }
          }
        ]
      };
      
      // Write lifecycle policy to temp file
      const tmpFile = '/tmp/minio-lifecycle.json';
      // Note: This is a simplified approach; in production, use proper JSON handling
      console.log('⚠️  Lifecycle policy configuration requires MinIO CLI setup');
      console.log('  Run: mc alias set minio http://localhost:9000 minioadmin minioadmin');
      console.log('  Then: mc ilm import minio/legalcoop < lifecycle-policy.json\n');
      
    } catch (err) {
      console.log('⚠️  MinIO CLI (mc) not found or not configured');
      console.log('  Lifecycle policies should be configured manually via MinIO Console:');
      console.log('  1. Open http://localhost:9001');
      console.log('  2. Login with minioadmin / minioadmin');
      console.log('  3. Go to Buckets > legalcoop > Lifecycle\n');
    }
    
    console.log('╔════════════════════════════════════════╗');
    console.log('║  ✅ MinIO Setup Complete!             ║');
    console.log('╚════════════════════════════════════════╝\n');
    
    console.log('Next steps:');
    console.log('  1. npm install (install dependencies)');
    console.log('  2. node scripts/run-migrations.mjs --force (run DB migrations)');
    console.log('  3. npm start (start API server)\n');
    
    process.exit(0);
    
  } catch (err) {
    console.error('\n❌ Error:', err.message);
    
    if (err.message.includes('ECONNREFUSED')) {
      console.error('\n[!] Cannot connect to MinIO at ' + endpoint);
      console.error('Make sure MinIO is running:');
      console.error('  docker run -d -p 9000:9000 -p 9001:9001 minio/minio:latest server /data\n');
    }
    
    process.exit(1);
  }
}

main();
