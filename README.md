# UnvCmmsWeb

This project was generated using [Angular CLI](https://github.com/angular/angular-cli) version 21.2.12.

## Development server

To start a local development server, run:

```bash
ng serve
```

Once the server is running, open your browser and navigate to `http://localhost:4200/`. The application will automatically reload whenever you modify any of the source files.

## Code scaffolding

Angular CLI includes powerful code scaffolding tools. To generate a new component, run:

```bash
ng generate component component-name
```

For a complete list of available schematics (such as `components`, `directives`, or `pipes`), run:

```bash
ng generate --help
```

## Building

To build the project run:

```bash
ng build
```

This will compile your project and store the build artifacts in the `dist/` directory. By default, the production build optimizes your application for performance and speed.

## Running unit tests

To execute unit tests with the [Vitest](https://vitest.dev/) test runner, use the following command:

```bash
ng test
```

## Work Order asset association

The Overview page loads current Work Order, OM, PM and asset data. Its
unclosed-work total excludes completed Work Orders; the year-to-date count
includes all Work Orders, OM and PM scheduled from January 1 through today
in the browser's local time zone. It resets automatically each calendar year
without deleting work, and the page refreshes its data at local midnight.
The status chart uses that same period and includes all three work types:
Work Orders in Assigned or In progress are in progress; unclosed OM/PM jobs
with a work log are in progress; completed jobs are closed and other unclosed
jobs are open. Work Orders with unrecognized statuses are reported separately
instead of being assigned to a status.
The daily line chart counts all Work Order, OM and PM jobs scheduled from
January 1 through today, starting its cumulative total at zero for that year.
The chart follows the browser's local dates and offers a daily data table.
Unusable dates are reported separately. Asset statistics describe the recorded `ACTIVE`
registry status, not equipment health or availability. The category bar chart
groups that same year-to-date workload by each job's linked asset category,
including categories with no jobs and a group for assets without a category.
Jobs whose asset or category cannot be found are counted separately and
excluded from the bars. Refresh reloads all sources; if any source fails, the
page reports the error instead of showing partial totals.

The Work Order API uses `assetId` instead of the former `asset` text field.
Orders created from the equipment phone page use that equipment's ID. In the
calendar, selecting an equipment code and location is optional; the selection
can also be changed or cleared while the order is editable. Asset history shows
only linked orders. Deploy the API update before the web app to enable changing
the equipment on existing orders.

Completed Work Order, OM and PM calendar entries are shown in green.

The Work Order phone page defaults to today's local date and lists all orders
scheduled for the selected date, regardless of equipment. New orders default
to that date. Changing the date prompts before discarding unsaved work or attachments.

The OM phone page also defaults to today's local date and lists the selected
equipment's OM jobs for the chosen date. New jobs default to that date, and
changing the date prompts before discarding unsaved work or attachments.

The PM phone page displays the inspection checklist for a scheduled PM job
when the equipment category exactly matches a supported, unambiguous name in
[pm-checklist.ts](./src/app/components/pm-phone-form/pm-checklist.ts). Other categories show a message instead of guessing a
form. The workbook's FO-BGM-MAN-08 is excluded because its index and sheet
describe different equipment. Each item starts unchecked; technicians can
record its status, measured value and remarks, including partial inspections.
Save them with the existing work completion button. The checklist and criteria
are stored as a snapshot on the PM job and are visible in PM history; closed
jobs cannot be edited. The workbook's example results are not prefilled.
Back up the database and deploy the API update before the web app; API startup
adds the nullable `pm_checklist` column to service records.

On the admin Work Order, OM and PM calendars, adding or opening a job navigates
to a separate form page. Returning to the calendar preserves the selected date and calendar view.
The form warns before discarding unsaved changes, including when navigating
away using browser back or the sidebar.
After a PM job is created, the form shows the same category-matched inspection
checklist as the phone page. Results are saved with the job and can be reopened
on either screen. A job with saved or unsaved inspection results cannot be
reassigned to another machine from this form.

On API startup, a one-time migration matches legacy `asset` values to a single,
exact equipment code. The old database column is retained for unmatched or
ambiguous values, which are reported in the API startup log and require manual
review. Back up the database before deploying, and deploy the API migration
before the updated web app.

## User directory

The user directory stores a unique username, full name, role, active status and
password hash. Sign in with an active account and its username and password;
both Argon2id and existing bcrypt hashes are supported. Users without a password
must have one set by an administrator. A password change revokes that user's
sessions, and at least one active administrator must remain.

Work Order, OM and PM closure and user-directory APIs require an authenticated
Administrator, including on mobile. Other existing API operations are not
protected by this change; restrict API access separately. Authentication
sessions expire after eight hours and are stored per browser tab. Login requests
are rate-limited per IP in each API process; apply distributed rate limiting at
the reverse proxy when running multiple instances. Use HTTPS for the web app and
API, and protect the application from XSS because the session token is accessible
to browser JavaScript.

Every web route except Login verifies the session before opening. If the session
is missing or expired, the app redirects to Login and returns to the requested
page after sign-in. History links in the asset form copy the current session to
the new tab, which detaches its opener after loading. Other new tabs have their
own sessions. The API still validates the copied session, including expiry and
logout. This navigation guard does not protect the other API operations mentioned
above.

When Login is opened directly without a return URL, smartphones go to Equipment
after sign-in; desktop and tablet browsers go to Work Orders. Device detection
uses the browser user agent.

Before deploying, ensure there is at least one active Administrator with a known
password in the existing user directory. Provision it in a trusted environment
before upgrading; user-management endpoints require an administrator after the
API update. API startup adds the `auth_sessions` table. Deploy the API and web
updates together; existing sessions will need to sign in.

## Maintenance GPS coordinates

The asset form also allows an optional manually entered latitude and longitude
for the equipment itself. These are separate from coordinates saved on a
maintenance job. API startup adds nullable GPS columns to `assets` via
AutoMigrate; deploy the API migration before the updated web app.

When saving or closing a Work Order, OM or PM job on a phone, the app requests
the current GPS position. The API stores it on the job and calculates the
distance in meters from that job's equipment coordinates. If GPS is unavailable,
the work is still saved and the previous job coordinates are retained; if the
equipment has no coordinates, the position is saved but the distance is empty.
The app warns in either case. API startup adds the required nullable job columns;
deploy the API update before the web app. Geolocation requires a secure browser
context (HTTPS or localhost) and location permission.

On the PM phone page, select a date to load that equipment's jobs for the
date. The current local date is selected initially; if there are multiple
jobs, select one from the list.

In an asset's Work Order, OM or PM history, select a row to open the record and its attachments
in a new browser tab without the sidebar. Use the close button to close it;
if the browser blocks this, close the tab manually. Select an image attachment
to view it full screen and zoom in or out. The record displays the equipment's
current equipment code.

Work Order detail pages require the API endpoint `GET /api/v1/workOrder/:id`;
deploy the API update before the web app.

The equipment page requests the device's current location. After the location
appears, open an OM or PM job and select **บันทึกพิกัด GPS** to save those
coordinates to that service record. Coordinates are not saved automatically,
and completed jobs cannot be changed. If no coordinates are available, return
to the equipment page and allow location access; browser geolocation requires
HTTPS or localhost. This is the device location, not a verified asset location.

The API adds nullable latitude and longitude columns to `service_records` on
startup via AutoMigrate. Deploy the API migration before the updated web app.

## Running end-to-end tests

For end-to-end (e2e) testing, run:

```bash
ng e2e
```

Angular CLI does not come with an end-to-end testing framework by default. You can choose one that suits your needs.

## Additional Resources

For more information on using the Angular CLI, including detailed command references, visit the [Angular CLI Overview and Command Reference](https://angular.dev/tools/cli) page.
