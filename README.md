<div align="center">
  <h1 style="font-size: 3rem; font-weight: bold;">Nepal Singing Bowls</h1>
  <p>A beautiful, spiritual, and authentic e-commerce platform for Nepalese singing bowls that feels calming, mystical, and deeply connected to the tradition of sound healing.</p>
</div>

This project is a modern, full-stack e-commerce and content management application built with Angular, Supabase, and the Google Gemini API. It provides a rich, multilingual experience for customers and a powerful, AI-enhanced dashboard for administrators.

---

## ✨ Features

### For Customers
- **Multilingual Support:** Full content translation in English, Traditional Chinese (繁體中文), and Nepali (नेपाली).
- **Browse & Discover:** Explore a rich catalog of authentic singing bowls and accessories.
- **Sound Healing Courses:** Learn about available courses and workshops.
- **Seamless Shopping Experience:** A fully-featured shopping cart and checkout process.
- **User Authentication:** Secure sign-up, login (email/password & Google), and session management.
- **Personalized Accounts:** Users can view their purchase history and see messages from administrators.
- **Contact Form:** Authenticated users can easily send messages to the site administrators.
- **Responsive Design:** A beautiful and functional experience across all devices, from mobile to desktop.

### For Administrators
- **Comprehensive Admin Dashboard:** A central hub for managing all aspects of the site.
- **Full CRUD Management:** Easily create, read, update, and delete Products, Courses, and Testimonials.
- **Order Management:** View all customer orders, update their status, and send messages to customers regarding specific orders.
- **User Management:** View all registered users and send them direct messages.
- **Dynamic Content Management (CMS):**
  - Update the homepage hero section (text and image).
  - Edit the multi-section "Our Story" (About) page.
  - Manage all legal policies (Privacy, Refund, Terms of Service).
  - Update site-wide contact information and social media links.
- **AI-Powered Features (Gemini):**
  - **Auto-Translation:** Instantly translate product descriptions, course details, and site content across all supported languages.
  - **AI Image Generation:** Generate unique, professional-quality images for products, courses, and site content directly from the dashboard using descriptive prompts.
- **Data Management:**
  - **Full Backup Export:** Download a complete JSON backup of the entire application database.
  - **Secure Data Import:** Restore the application from a backup file with a single click, with safeguards to protect the current admin's account.
- **Secure & Robust:** Built with role-based access control and database security rules (RLS).

---

## 🛠️ Tech Stack

- **Frontend:** **Angular** (v21+) utilizing modern features like Standalone Components, Signals for state management, and a Zoneless change detection strategy for optimal performance.
- **Styling:** **Tailwind CSS** for a utility-first, responsive, and highly customizable design.
- **Backend-as-a-Service (BaaS):** **Supabase**
  - **Database:** PostgreSQL for robust, relational data storage.
  - **Authentication:** Manages user sign-ups, logins (including Google OAuth), and sessions.
  - **Storage:** Securely hosts all uploaded and AI-generated images.
  - **Realtime:** Provides live updates in the admin dashboard when data changes.
- **Artificial Intelligence:** **Google Gemini API** (`@google/genai`) for advanced multilingual translation and generative image capabilities.

---

## 🚀 Setup and Running the Project

This project is designed to work with a Supabase backend. Follow these steps to get your own instance running.

### Step 1: Set Up Supabase Backend

1.  Create a new project on [Supabase](https://supabase.com/).
2.  Once your project is ready, go to **Project Settings** > **API** and copy your **Project URL** and **anon/public key**.
3.  Open `src/services/supabase.service.ts` and replace:
    - `YOUR_SUPABASE_URL` with your actual Project URL
    - `YOUR_SUPABASE_ANON_KEY` with your actual anon/public key
4.  Navigate to the **SQL Editor** from the left-hand menu.
5.  Click **"New query"**.
6.  Open the `supabase_setup.txt` file in this project.
7.  Copy the **entire content** of the script.
8.  Paste the script into the Supabase SQL Editor and click **"RUN"**.

This script will create all the necessary tables, functions, storage buckets, and row-level security policies for the application to function correctly.

### Step 2: First-Time Admin Account Setup

The application has a built-in setup process for creating the first administrator.

1.  Run the application.
2.  The app will automatically detect that no admin account exists and will redirect you to the `/setup` page.
3.  Fill out the form with your desired administrator details (full name, email, and a secure password).
4.  Click **"Create Admin Account"**.

After successful creation, you will be redirected to the Admin Dashboard. The setup page will now be inaccessible as long as an admin account exists.

### Step 3: Configure Gemini API Key (Optional but Recommended)

To enable the powerful AI features (auto-translation and image generation), you need to add your Google Gemini API key.

1.  Log in with the admin account you just created and go to the **Admin Dashboard**.
2.  Navigate to the **"Data Management"** tab.
3.  Find the **"AI Service Configuration"** section at the bottom.
4.  Click **"Set Key"**, paste your Google Gemini API key into the dialog, and click **"Save Key"**.

The key is stored securely in your browser's local storage and is now ready to use across the admin dashboard.

---

## 📦 Local Deployment

To build and deploy this project for a local or self-hosted environment, follow these steps:

1.  **Install Dependencies:**
    ```bash
    npm install
    ```
2.  **Build the Project:**
    ```bash
    npm run build
    ```
    This will create a `dist/` folder with the compiled application files.
3.  **Copy Assets:**
    The application requires the `public/assets` folder (containing translation files) to be available at runtime. Copy this folder into your `dist/` directory so it's served alongside your `index.html`.

Your `dist/` folder is now ready to be served by any static web server.

---

## 📝 TODO / Future Enhancements

- **Payment Gateway Integration:** Implement a payment provider (like Stripe) to handle real-time transactions during checkout.
- **Enhanced User Messaging:** Develop a real-time chat-like interface for communication between administrators and users.
