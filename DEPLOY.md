# คู่มือ Deploy ระบบ POS ร้านนวดละมุน (Lamun POS) ขึ้น Vercel + Cloud PostgreSQL

โปรเจกต์นี้แบ่งเป็น 2 ส่วนชัดเจน (`backend/` และ `frontend/`) และตั้งค่าไว้พร้อม Deploy ขึ้น **Vercel** โดยใช้ฐานข้อมูล **PostgreSQL บนคลาวด์ (Neon หรือ Supabase ฟรี)**

---

## ขั้นที่ 1: สร้างฐานข้อมูล PostgreSQL ฟรี (เลือก Neon หรือ Supabase)

### วิธีที่ A: ใช้ Neon (แนะนำ — เร็วและฟรี)
1. สมัครและล็อกอินที่ https://neon.tech
2. กด **Create a Project** ตั้งชื่อ `lamun-pos` (เลือก Region: **Singapore `ap-southeast-1`**)
3. คัดลอกค่า **Connection String** (ขึ้นต้นด้วย `postgresql://...`) เก็บไว้ใช้เป็นค่า `DATABASE_URL`

### วิธีที่ B: ใช้ Supabase
1. สมัครและล็อกอินที่ https://supabase.com → สร้างโปรเจกต์ใหม่ (Region: **Singapore**)
2. ไปที่ **Project Settings → Database → Connection string → URI** คัดลอกลิงก์ `postgresql://...` (ใส่รหัสผ่าน DB ที่ตั้งไว้)

---

## ขั้นที่ 2: อัปโหลดโค้ดขึ้น GitHub
โปรเจกต์นี้ถูก `git init` และ commit ไว้เรียบร้อยแล้ว แค่สร้าง Repository เปล่าบน https://github.com/new (ชื่อเช่น `lamun-pos`) แล้วรันใน PowerShell:

```powershell
cd C:\Users\trans\.gemini\antigravity\scratch\lamun-pos
git remote add origin https://github.com/<USERNAME_ของคุณ>/lamun-pos.git
git branch -M main
git push -u origin main
```

---

## ขั้นที่ 3: Deploy ฝั่ง `backend/` ขึ้น Vercel (โปรเจกต์ที่ 1)
1. ไปที่ https://vercel.com/new → กด **Import** โปรเจกต์ `lamun-pos` จาก GitHub
2. ตั้งค่า **Project Name**: `lamun-pos-backend`
3. ตรง **Root Directory** กด **Edit** แล้วเลือกโฟลเดอร์ **`backend`**
4. เปิดหัวข้อ **Environment Variables** แล้วใส่ค่า 3 ตัวนี้:
   | Key | Value |
   |---|---|
   | `DATABASE_URL` | ลิงก์ `postgresql://...` จาก Neon / Supabase |
   | `NEXTAUTH_SECRET` | รหัสลับสุ่มยาวๆ เช่น `lamun-prod-secret-9f8e7d6c5b4a3210` *(จดไว้ใช้ค่าเดียวกันใน Frontend!)* |
   | `NEXTAUTH_URL` | ใส่ชั่วคราวเป็น `https://lamun-pos-frontend.vercel.app` *(มาแก้ให้ตรงกับ URL จริงหลัง Deploy Frontend เสร็จ)* |
5. กด **Deploy**
   - ระบบจะรัน `npm run vercel-build` อัตโนมัติ ซึ่งจะสร้างตารางฐานข้อมูล (`prisma db push`) และใส่ข้อมูลตัวอย่าง 2 สาขา (**สาขาอารีย์ `ARI`** + **สาขาทองหล่อ `THG`**) พร้อมบัญชีทดลองให้ทันที!
6. เมื่อ Deploy เสร็จ คัดลอก URL ของ Backend (เช่น `https://lamun-pos-backend.vercel.app`) และลองเปิด `/api/health` เช็คว่าขึ้น `"status": "ok"`

---

## ขั้นที่ 4: Deploy ฝั่ง `frontend/` ขึ้น Vercel (โปรเจกต์ที่ 2)
1. ไปที่ https://vercel.com/new → กด **Import** โปรเจกต์ `lamun-pos` เดิมอีกครั้ง
2. ตั้งค่า **Project Name**: `lamun-pos-frontend`
3. ตรง **Root Directory** กด **Edit** แล้วเลือกโฟลเดอร์ **`frontend`**
4. เปิดหัวข้อ **Environment Variables** แล้วใส่ค่า 3 ตัวนี้:
   | Key | Value |
   |---|---|
   | `BACKEND_URL` | URL ของ Backend จากขั้นที่ 3 (เช่น `https://lamun-pos-backend.vercel.app` **ไม่ต้องมี `/` ต่อท้าย**) |
   | `NEXTAUTH_URL` | URL ของ Frontend โปรเจกต์นี้ (เช่น `https://lamun-pos-frontend.vercel.app`) |
   | `NEXTAUTH_SECRET` | **ต้องใส่ค่าเดียวกับใน Backend ทุกตัวอักษร!** |
5. กด **Deploy** แล้วเปิดเข้าใช้งานได้เลย!

---

## บัญชีสำหรับเข้าสู่ระบบครั้งแรก (เปลี่ยนรหัสผ่านเมื่อใช้งานจริง)
| บทบาท | อีเมล | รหัสผ่าน | สิทธิ์ |
|---|---|---|---|
| เจ้าของร้าน (`OWNER`) | `owner@lamun.local` | `owner1234` | ทุกสาขา + จัดการสาขา + คำนวณต้นทุน/กำไร + รายงานรวม |
| ผู้จัดการ (อารีย์) | `manager@lamun.local` | `manager1234` | สาขาอารีย์ + รายงาน/ต้นทุน |
| พนักงาน (อารีย์ / ทองหล่อ) | `ploy@lamun.local` / `mint@lamun.local` | `staff1234` | ขายหน้าร้าน + คิว + ลูกค้า + สต็อก |
| หมอนวด (อารีย์ / ทองหล่อ) | `aoy@lamun.local` / `fah@lamun.local` | `therapist1234` | ดูคิวงาน |
| ลูกค้าทั่วไป (จองออนไลน์) | เปิด `/book` ได้เลยไม่ต้องล็อกอิน | — | ผูกกับปุ่ม LINE OA Rich Menu ได้ทันที |

---

## การกลับมารันทดสอบบนเครื่องแบบ Local SQLite (ไม่ต้องต่อเน็ต/Postgres)
หากต้องการรันบนเครื่องตัวเองด้วยไฟล์ `dev.db` เหมือนเดิม:
```powershell
cd C:\Users\trans\.gemini\antigravity\scratch\lamun-pos\backend
npm.cmd run db:use-sqlite
npm.cmd run dev
```
*(ก่อน `git push` ขึ้น Vercel อย่าลืมสลับกลับเป็น Postgres ด้วย `npm.cmd run db:use-postgres`)*

## การ Deploy ด้วย Docker (ทางเลือกสำหรับ VPS)
```bash
docker compose up -d --build
```
