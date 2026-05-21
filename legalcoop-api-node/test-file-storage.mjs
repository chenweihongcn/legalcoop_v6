#!/usr/bin/env node

/**
 * Quick test script for file storage API
 * Usage: node test-file-storage.mjs [baseUrl] [jwtToken]
 * Example: node test-file-storage.mjs http://localhost:3000 "eyJh..."
 */

import axios from "axios";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dir = path.dirname(fileURLToPath(import.meta.url));
const baseUrl = process.argv[2] || "http://localhost:3000";
const jwtToken = process.argv[3];

if (!jwtToken) {
  console.error("❌ JWT token required. Usage: node test-file-storage.mjs <baseUrl> <token>");
  process.exit(1);
}

const client = axios.create({
  baseURL: baseUrl,
  headers: {
    "Authorization": `Bearer ${jwtToken}`,
    "Content-Type": "application/json"
  }
});

async function test() {
  console.log(`\n🧪 File Storage API Test Suite`);
  console.log(`📍 Base URL: ${baseUrl}`);
  console.log(`\n${"=".repeat(60)}\n`);

  try {
    // 1. Request upload intent
    console.log("1️⃣  Requesting upload intent...");
    const uploadIntentRes = await client.post("/api/tenant/files/presign-upload", {
      fileName: "test-document.pdf",
      contentType: "application/pdf",
      fileType: "DOCUMENT",
      caseId: "CASE-TEST-001"
    });

    if (uploadIntentRes.status !== 200) {
      throw new Error(`Upload intent failed: ${uploadIntentRes.status}`);
    }

    const { fileId, uploadUrl, objectKey } = uploadIntentRes.data.data;
    console.log(`✅ Upload intent granted`);
    console.log(`   📦 File ID: ${fileId}`);
    console.log(`   🔑 Object Key: ${objectKey}`);
    console.log(`   ⏱️  Expires in 1 hour\n`);

    // 2. Create test file content
    console.log("2️⃣  Creating test file...");
    const testContent = Buffer.from("This is a test PDF document for LegalCoop file storage\n".repeat(100));
    const testHash = crypto.createHash("sha256").update(testContent).digest("hex");
    console.log(`✅ Test file created`);
    console.log(`   📏 Size: ${testContent.length} bytes`);
    console.log(`   🔐 SHA-256: ${testHash.substring(0, 16)}...\n`);

    // 3. Upload to presigned URL
    console.log("3️⃣  Uploading file to storage backend...");
    try {
      const uploadRes = await axios.put(uploadUrl, testContent, {
        headers: { "Content-Type": "application/pdf" }
      });
      console.log(`✅ File uploaded to S3/MinIO`);
      console.log(`   HTTP Status: ${uploadRes.status}\n`);
    } catch (uploadErr) {
      // MinIO/S3 may return 200 or 301 for successful upload
      if (uploadErr.response && uploadErr.response.status < 400) {
        console.log(`✅ File uploaded (Status: ${uploadErr.response.status})\n`);
      } else {
        throw uploadErr;
      }
    }

    // 4. Complete upload
    console.log("4️⃣  Completing upload...");
    const completeRes = await client.post("/api/tenant/files/complete", {
      fileId,
      fileSize: testContent.length,
      sha256: testHash
    });

    if (completeRes.status !== 200) {
      throw new Error(`Complete failed: ${completeRes.status}`);
    }

    console.log(`✅ Upload completed`);
    console.log(`   📦 File ID: ${completeRes.data.data.fileId}`);
    console.log(`   ✔️  Status: ${completeRes.data.data.status}\n`);

    // 5. Request download intent
    console.log("5️⃣  Requesting download intent...");
    const downloadIntentRes = await client.get(`/api/tenant/files/${fileId}/presign-download`);

    if (downloadIntentRes.status !== 200) {
      throw new Error(`Download intent failed: ${downloadIntentRes.status}`);
    }

    const { downloadUrl, fileName } = downloadIntentRes.data.data;
    console.log(`✅ Download intent granted`);
    console.log(`   📄 File name: ${fileName}`);
    console.log(`   ⏱️  Expires in 5 minutes\n`);

    // 6. Download file
    console.log("6️⃣  Downloading file...");
    const downloadRes = await axios.get(downloadUrl);
    const downloadedContent = Buffer.from(downloadRes.data);
    const downloadedHash = crypto.createHash("sha256").update(downloadedContent).digest("hex");

    if (downloadedHash === testHash) {
      console.log(`✅ File downloaded and integrity verified`);
      console.log(`   📏 Size: ${downloadedContent.length} bytes`);
      console.log(`   🔐 SHA-256 match: ${testHash.substring(0, 16)}...\n`);
    } else {
      throw new Error("Downloaded file hash does not match original!");
    }

    console.log(`${"=".repeat(60)}`);
    console.log(`\n🎉 All tests passed!\n`);
    
  } catch (err) {
    console.error(`\n❌ Test failed: ${err.message}`);
    if (err.response) {
      console.error(`HTTP ${err.response.status}:`, err.response.data);
    }
    process.exit(1);
  }
}

test();
