import type { Metadata } from "next";
import Link from "next/link";
import BrandMark from "@/components/BrandMark";

export const metadata: Metadata = { title: "Privacy Policy — Focus System" };

const UPDATED = "November 12, 2026";

export default function PrivacyPage() {
  return (
    <div className="legal-page">
      <article className="legal-card">
        <Link href="/" className="brand legal-brand">
          <span className="brand-mark">
            <BrandMark />
          </span>
          <span>Focus System</span>
        </Link>
        <h1>Privacy Policy</h1>
        <p className="legal-updated">Last updated: {UPDATED}</p>

        <p>
          Focus System (the website at focus-system-amber.vercel.app and the Focus System mobile app) helps you plan tasks
          and run focus sessions. This policy explains what we collect and how we use it. In short:{" "}
          <strong>we only store what the app needs to work, we never sell your data, and you can delete it at any time.</strong>
        </p>

        <h2>What we collect</h2>
        <ul>
          <li>
            <strong>Account details</strong> — your name, email address and a securely hashed password (bcrypt). We never
            store your password in plain text.
          </li>
          <li>
            <strong>Your content</strong> — tasks, subtasks, goals, focus sessions, settings, XP and streaks that you
            create.
          </li>
          <li>
            <strong>Time zone</strong> — so &quot;today&quot; and reminders match your local day.
          </li>
          <li>
            <strong>Screen time (optional, Android)</strong> — if you turn on Focus Guard and grant <em>Usage access</em>,
            the app reads how long each app was in the foreground on your phone and sends daily totals per app (app
            name, minutes, number of opens) to your account so you can see them in the Focus hub. The list of apps
            you chose to block is stored with your settings.
          </li>
          <li>
            <strong>Reel Score (optional, Android)</strong> — with the Focus Guard accessibility service enabled, the
            app counts how many short videos (Reels, Shorts, TikTok, Spotlight) you scroll past and how many it
            closed, per platform per day. Only these counts are stored. The service never reads, stores or transmits
            the content of what you see, your messages or anything you type.
          </li>
          <li>
            <strong>Google Calendar (optional)</strong> — if you connect Google Calendar, we store an encrypted
            refresh token and the email of the connected account, and we create, update and delete calendar events
            that mirror your tasks (title, notes, date and time). Importing events creates tasks from their title,
            notes and time. We only use Google user data to provide this sync; we never share it or use it for ads.
            You can disconnect at any time, which revokes the token.
          </li>
        </ul>
        <p>
          We do <strong>not</strong> collect your location, contacts, photos, advertising identifiers or device
          identifiers, and the app contains no ads or third-party analytics.
        </p>

        <h2>How we use it</h2>
        <ul>
          <li>To sign you in and keep your data in sync between the website and the app.</li>
          <li>To show reminders, focus alarms and your home-screen widget. These notifications are generated on your device.</li>
          <li>We do not sell, rent or share your personal data with third parties for marketing.</li>
        </ul>

        <h2>Where it is stored</h2>
        <p>
          Data is stored in a PostgreSQL database hosted by Neon (United States) and served through Vercel. All traffic is
          encrypted in transit (HTTPS/TLS). On your phone, your sign-in token is kept in encrypted storage and is excluded
          from device backups.
        </p>

        <h2>Permissions used by the app</h2>
        <ul>
          <li><strong>Notifications</strong> — focus countdown, break alarms and task reminders.</li>
          <li><strong>Alarms &amp; reminders</strong> — so session and break alarms ring on time.</li>
          <li><strong>Run at startup</strong> — to restore scheduled reminders after the phone restarts.</li>
          <li><strong>Full-screen alarms</strong> — so a task or session alarm can appear over the lock screen.</li>
          <li><strong>Internet</strong> — to sync with your account.</li>
          <li>
            <strong>Usage access (optional)</strong> — Focus Guard uses it to measure screen time per app and to
            notice which app is open so blocked apps can be closed during a focus session.
          </li>
          <li>
            <strong>Accessibility service (optional)</strong> — Focus Guard uses the AccessibilityService API only to
            (1) recognise when a blocked app or a short-video surface (Reels, Shorts, For You, Spotlight) is on
            screen and close it, and (2) count short videos for your Reel Score. It is not an accessibility tool; it
            is disclosed and enabled by you in the app, and you can turn it off in Android Settings → Accessibility
            at any time. It does not collect personal or sensitive data.
          </li>
        </ul>

        <h2>Your choices and rights</h2>
        <ul>
          <li>
            <strong>Delete your account</strong> — in the app (Settings → Delete account) or on the website (Settings →
            Delete account). This permanently deletes your account and all associated data immediately.
          </li>
          <li>
            <strong>Export your data</strong> — on the website (Settings → Export JSON).
          </li>
          <li>You can turn notifications off at any time in Settings or in your phone&apos;s system settings.</li>
        </ul>

        <h2>Children</h2>
        <p>Focus System is not directed to children under 13 and we do not knowingly collect their data.</p>

        <h2>Changes</h2>
        <p>If this policy changes, we will update the date above. Continued use means you accept the updated policy.</p>

        <h2>Contact</h2>
        <p>
          Questions or requests: open an issue at{" "}
          <a href="https://github.com/samratcodes/Focus_System/issues">github.com/samratcodes/Focus_System</a>.
        </p>
      </article>
    </div>
  );
}
