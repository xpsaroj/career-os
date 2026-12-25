# Using CareerOS

## First use

Enter your email and choose **Email me a link**. Follow the link in your inbox, check the address and choose **Continue to CareerOS**. This creates an account on first use and signs you in on later visits. Links expire after 15 minutes and work once. Request another link if needed. Use **Settings → Sign out** to end the current session.

Wait for **Saved** before switching devices. Refresh to load changes from another device. If you see a conflict, copy the edits you want to keep before choosing **Discard changes and reload** in Settings.

1. Each account starts with an empty workspace.
2. Add an application. Paste its description and save it, or save and schedule an event. Click a status to change it inline. Use the sliders at the right of the toolbar to add columns and manage sidebar blocks. Open a new Notes or Tasks block by clicking its title.
3. Open **Resumes & CVs**. Choose New resume or New CV to edit sections visually or import CareerOS JSON. The CV starter includes research, publications, certifications and teaching. The full-page editor shows a live PDF preview with zoom controls. On a phone, switch between **Edit** and **Preview**. Save before refreshing, then reopen the document from its own link in the library. Both formats export selectable-text PDFs.
4. **Upload** accepts PDF, DOC, DOCX, PNG, JPEG and CareerOS JSON files. PDF and Word files retain their original formatting. You can preview PDFs and images, download originals, link documents to jobs and optionally paste relevant text for tailoring. JSON opens in the editor. Uploads are limited to 5 MB each. Originals are stored in your account’s private SeaweedFS directory.
5. Open a job and choose Tailor resume or Tailor CV. Pick a source document and copy the prompt for your model. Paste returned JSON in the JSON tab and review the PDF before using it.

## Calendar and reminders

Choose **Calendar → New event** or **Save & schedule** from an application. Select Interview, Deadline or another event type. Check the date, time and displayed time zone. New events use your device’s time zone. The reminder goes to your verified email an hour before the event by default. You can choose 15 minutes, one hour, one day or Off. Events saved inside the reminder window qualify immediately if still upcoming. Editing the time reschedules the reminder. Deleting an event cancels pending delivery.

Use **Settings → Calendar reminders** to turn all reminders off. Emails can include the event title, company and scheduled time. Sample events are skipped. Imported events without a time zone use the importing device’s zone.

## Company suggestions

Open **Suggestions → Add company**. Enter a company name and public HTTPS website, careers URL or board. The Rust API follows a careers link and checks [Greenhouse](https://developers.greenhouse.io/job-board.html), [Lever](https://github.com/lever/postings-api), [Ashby](https://developers.ashbyhq.com/docs/public-job-posting-api), structured JobPosting data and common links to technical roles. If no roles appear, try the direct job board. Some sites use JavaScript or restrict automated access. Check the original posting for availability.

Customize comma-separated role keywords, location and remote preferences, then choose Save preferences. Results rank by matching title terms and date when available. Clear filters to see all detected roles. Save job adds a Saved entry in Applications with the original URL. It does not submit an application.

CareerOS checks sites when the Suggestions page opens and when you click Check openings. Only enter public links. Website URLs go to your CareerOS server. The scanner accepts public IPv4 HTTPS sites, limits page sizes and redirects, and temporarily caches results for ten minutes. It returns up to 1,500 jobs per site. No server background polling or AI usage is required.

## Mail and replies

Click the expand icon in the composer header for a full-screen workspace. Use the same control to restore the side panel without losing your draft.

Choose **Mail → Write** or **Reply** beside an application. Paste the incoming message for a reply, with the original timestamp if it uses relative dates. Add availability, experience or instructions. Expand **Prompt for your AI model** to copy the prompt. Paste a normal email into Message or use **Paste a model’s JSON reply** to review a suggested reply and event. If a provider is configured in Settings you can also choose Generate.

Select text in **Markdown** and use the bottom toolbar to add emphasis, color, size, links, lists or quotes. Use **Preview** to check the result. **Copy formatted** copies rich text where supported and falls back to plain text. Use the paperclip to select multiple device files up to 20 MB combined. Saving a draft stores supported attachments in your account. Use up to 20 PDF, Word, PNG or JPEG files, each at most 5 MB. For other formats, download the .eml before closing. A selected resume or CV is included automatically in **Draft (.eml)** along with device files and both HTML and plain text. Open it with an email client that supports draft files. Check recipients, including Cc and Bcc, before sharing a draft file.

**Open in Gmail** saves a draft in CareerOS and opens Gmail with the recipient, subject and plain text in a new compose URL. That URL may appear in browser history. To avoid putting sensitive text in a URL, copy the message manually and open Gmail yourself. Confirm the sending account and attach any documents manually using the download button. If the app or browser ignores prefilled fields, use Copy formatted. For a threaded reply, copy the text, choose Find thread in Gmail, then paste into Reply in the original conversation.

CareerOS never checks the inbox or sends mail. After sending, choose **Mark sent** for a linked job. Update Email status in the job details when someone replies. Saving a draft stores the recruiter text and your notes in the current workspace.

## Install CareerOS

Open the hosted site over HTTPS or use localhost on the server computer. Choose **Settings → Install CareerOS**. In Chrome or Edge you can also use the browser install menu. In Safari on iPhone or iPad use **Share → Add to Home Screen** and enable Open as Web App where available. In supported macOS Safari versions choose **File → Add to Dock**. See [MDN installation support](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable).

Opening the workspace requires an online session check. The installed app caches public assets. If the connection drops while editing, pending changes queue in memory. Reloading or closing the tab loses unsaved changes. Keep it open until **Saved** appears. Files, job lookup, remote models and Gmail need a connection.

## Model settings

Manual prompts are the default. For direct analysis enter your Gemini model ID and key or an OpenAI-compatible chat completions URL, model ID and optional key in Settings. The endpoint must accept browser requests from your origin. Use HTTPS or a localhost endpoint. Model credentials are in browser memory until reload. Only use keys and providers you trust on that device.

When you choose Generate, the browser sends the prompt directly to your provider. Application prompts include job details, the selected document text and instructions. Reply prompts include up to 4,000 characters of pasted mail, the subject, job title, company, local time zone and any supplied timestamp. Both can include your display name, existing draft and additional instructions. Binary files stay out of model requests. Review model suggestions before changing a status or adding an event.

## Resume format

```json
{
  "name": "Your name",
  "contact": "Email · Location · Portfolio",
  "sections": [
    {"title": "Experience", "lines": ["Role | Employer | Dates", "- Describe the engineering result and how you achieved it."]},
    {"title": "Education", "lines": ["Degree | Institution"]},
    {"title": "Skills", "lines": ["Languages and tools"]}
  ]
}
```

Campus uses a centered serif header and ruled sections. Backend uses a left-aligned name and serif headings. Systems uses a blue accent and sans-serif type. The gallery includes fictional technical examples and editable JSON. Replace all fictional material before applying. Existing Classic, Engineering and Graduate documents open in Campus, Backend and Systems respectively.

The layouts use [Jake Gutierrez’s resume](https://github.com/jakegut/resume) and [Sourabh Bajaj’s developer resume](https://github.com/sb2nov/resume) as visual references. CareerOS uses its own PDF renderer and original example content. All three generate selectable text on A4 paper. Standard PDF fonts support Western Latin text. Unsupported characters trigger a preview error. Check page breaks before sending.

The template designs draw on [Microsoft's parser advice](https://careers.microsoft.com/v2/global/en/transparency.html), [Amazon recruiters' guidance](https://www.aboutamazon.com/news/workplace/amazon-job-application-resume-writing-tips) and the [Tech Interview Handbook](https://www.techinterviewhandbook.org/resume/). These designs have no employer endorsement or guaranteed screening result.

Company marks identify the fictional applications and belong to their respective owners. Inter is bundled via Fontsource. Interface icons are from Lucide.

### Example PDFs

- [Campus](../examples/Campus.pdf)
- [Backend](../examples/Backend.pdf)
- [Systems](../examples/Systems.pdf)
