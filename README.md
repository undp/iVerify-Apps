> **Versions:** iVerify is now on **V3** (the iVerify Backoffice). See [VERSIONS.md](VERSIONS.md) for what V1, V2 and V3 are and what changed in each.

> **This is the `back-office` branch: the new iVerify Backoffice (`apps/backoffice`, `apps/backoffice-web`, `apps/triage`).**
> The Meedan Check era apps and libraries (`publisher`, `wp-client`, the old email and common libraries, and the Meedan
> Check client) were removed here on purpose and live on in `main`, which the countries that have not cut over still run.
> **Never open a pull request from this branch to `main`: it would delete them.** The text below describes that
> earlier platform and is kept for reference.

## **Index**

- [**Solution**](#solution)
- [**Technical Overview**](#technical-overview)
- [**Components**](#components)
- [**Functionalities**](#main-functionalities)
- [**Deployment**](#deployment)
  - [Pre-requisites](#pre-requisites)
  - [Environment variables](#environment-variables)
  - [Installation and development ](#installation-and-development)
  - [Deployment ](#deployment-1)
- [**API reference**](#api-reference)
- [**Release notes**](#release-notes)
- [**Support**](#governance-and-support)

<a name="solution"></a>

## **Solution**

IVerify processes articles and outputs reports with a determination of their veracity. The inputs are either manual, by members of the public or the iVerify team, or automated. People can submit articles for review via text (WhatsApp, SMS, and more) or directly through the iVerify platform.

These reports are then sent to the team of in-person fact-checkers, composed of individuals linked to one or several national counterparts that have been capacitated and equipped through the iVerify’s initiative. As part of their fact-checking assignment, the team follows up with the people or institutions mentioned in a story to determine the veracity of the claims made. If those in-person verifiers find hate speech, disinformation, or misinformation, they flag it and publish an article on the iVerify website to let the world know. iVerify leverages open-source technology, Meedan Check, to help. It uses human-in-the-loop machine learning to match content so that anything already labeled false doesn't have to be reviewed again, improving efficiency. All these tools and approaches are open and available to anyone to use.

The idea is a set of integrations built around the Meedan Check platform, providing additional features to facilitate the fact-checking process and the dissemination of fact-checked stories to the public.

<a name="overview"></a>

## **Technical Overview**

The solution comprises of 5 custom components (iVerify Dashboard, WordPress website, Dashboard API, Publisher bot, Triage bot) plus 3 external components integrated in the solution (Meedan Check, Perspective/Detoxify). Each custom component is deployed as an independent application within a dedicated Docker container. These are

- The WordPress website container
- The Publisher bot container
- The Triage bot container

<!-- *	The iVerify Dashboard container
*	The Dashboard API container -->

**This repository**, undp-iverify is the set of [Node.js](https://nodejs.org/en/) apps responsible for the integration and data analytics layers in the iVerify toolset to be used in addressing information pollution (misinformation) and hate speech nationally.

For the **WordPress website** component please visit [undp-iVerify-web](https://github.com/undp/undp-iVerify-web).

<a name="components"></a>

## **Components**

There are 2 different apps, conveniently held in a single [Nrwl/Nx](https://nx.dev/getting-started/intro) monorepo:

<!-- *  **api**: the backend for the Dashboard, build with [Nest.js](https://nestjs.com/) -->
<!-- *  **iverify**: the frontend for the Dashboard, built with [Angular](https://angular.io/) -->

- **triage**: a backend app built with [Nest.js](https://nestjs.com/) responsible for the triage of toxic social media content

Additionally, a **MySql database** is required for persistence.

<a name="funcs"></a>

## **Main functionalities**

**Integration features:**

The system integrates with the fact-checking portal [Meedan Check](https://meedan.com/check) and provides extra channels for both the publication of fact-checking reports and the tipline for incoming stories.

- **Meedan Check - WordPress:**
  <br></br>

  - Publication on WordPress of Meedan Check reports:
    <br></br>

    When a fact-checking report is published in Meedan Check, a webhook triggers the publication of a corresponding article on the WordPress site.
    <br></br>

    ![Image](./docs/publication.drawio.svg)

  <br></br>

  - Creation of Meedan Check items from WordPress (story suggestion):
    <br></br>

    The WordPress site can also serve as a tipline source for Meedan Check. The public can submit a url with or without related images and a discription for a story to fact-check and a corresponding fact-checking item will be created on Meedan Check.
    <br></br>

    ![Image](./docs/submit-a-story.drawio.svg)

  <br></br>

  - Fact checking result as a feedback:
    <br></br>

    If the fack checked content is submitted through the iVerify Wordpress and if the user has requested to notify after the fact checking process, User will be notified to the provided email about the publication of the content with results.
    <br></br>

    ![Image](./docs/fact-checking-result.drawio.svg)

  <br></br>

<!-- **Data Analytics:**

The Dashboard front-end offers data visualizations of several indicators giving a pulse of the fact-checking and publication activity. This is achieved by a combination of scheduled jobs that interrogate the Meedan Check DB and webhooks that receive data from Check when something happens (e.g. when an item has changed state Check will notify the **api** server so that it can calculate ticket response and resolution velocity).
<br></br>


![Image](./docs/stats.drawio.svg) -->

<br></br>

<a name="installation"></a>

## **Deployment**

<a name="prereq"></a>

#### **Pre-requisites**

- A working instance of Meedan Check
- Meedan check folders and annotation structure as per the Iverify Standard.
- On Meedan Check, there must be webhooks configured to hit these endpoints:
  - Event `report_published` sends data to the endpoint: `PUBLISHER_URL/publish/publish-webhook`

- Both endpoints receive a minimum payload containing the dbid of the item that triggered the event. <!-- iVerifyApps will subsequently fetch the additional data it needs from Meedan Check. --> Instructions for how to set up a webhook (or _bot_) are on the [Check Wiki](https://github.com/meedan/check/wiki/Create-Bots-on-Check)
- A WordPress website with [Secure Custom Fields](https://www.advancedcustomfields.com/) plugin enabled (see [undp-iVerify-web](https://github.com/undp/undp-iVerify-web) for detailed instructions on how to set up the WordPress site)

<a name="envs"></a>

#### **Environment variables**

The apps need a number of environment variables that can be stored in a single `.env` file at the root of the project. This is the list of the variables needed:

- `CHECK_API_URL`: URL of the Meedan Check instance
- `CHECK_API_TOKEN`: Meedan Check authentication token
- `CHECK_API_TEAM`: Meedan Check team's slug
- `CHECK_TIPLINE_FOLDER_ID`: ID of the Meedan Check folder for items from WordPress tipline

<!--  -->

- `WP_SECRET`: secret token for the authentication of iVerify WordPress on Triage
- `WP_URL`: url of iVerify WordPress
- `WP_USERNAME`: login for iVerify WordPress REST API
- `WP_PASSWORD`: login for iVerify WordPress REST API
- `WP_PUBLISHED_FOLDER`: ID of the Meedan Check folder where published items are moved to

<!--  -->

- `DB_USER`: Database credentials
- `DB_PORT`: Database credentials
- `DB_HOST`: Database credentials
- `DB_NAME`: Database credentials
- `DB_PASSWORD`: Database credentials
- `language`: language ('en' or 'es')

<!--  -->

- `VIOLATION_TASK_ID`: ID for task 'Violation Type' on Meedan Check
- `UNSTARTED_VALUE`: 'value' property of validation statuses on Meedan Check
- `IN_PROGRESS_VALUE`: 'value' property of validation statuses on Meedan Check
- `FALSE_VALUE`: 'value' property of validation statuses on Meedan Check
- `TRUE_VALUE`: 'value' property of validation statuses on Meedan Check
- `MISLEADING_VALUE`: 'value' property of validation statuses on Meedan Check
- `OUT_OF_SCOPE_VALUE`: 'value' property of validation statuses on Meedan Check
- `PARTLY_FALSE_VALUE`: 'value' property of validation statuses on Meedan Check
- `INCONCLUSIVE_VALUE`: 'value' property of validation statuses on Meedan Check
- `PRE_CHECKED_VALUE`: 'value' property of validation statuses on Meedan Check
- `JWT_SECRET`: secrets for Dashboard authentication through iVerify WordPress
- `WT_SECRET_TOKEN`: secrets for Dashboard authentication through iVerify WordPress
- `CLIENT_ID`: secrets for Dashboard authentication through iVerify WordPress
- `CLIENT_SECRET`: secrets for Dashboard authentication through iVerify WordPress
- `REDIRECT_URI`: secrets for Dashboard authentication through iVerify WordPress.

<a name="inst_dev"></a>

#### **Installation and development**

- To install dependencies: `npm i`
- To run **triage** locally: `npx nx serve triage`

<!-- * To run **api** locally: `npx nx serve api`
* To run **iverify** locally: `npx nx serve iverify` -->

<a name="devploy"></a>

#### **Deployment**

All the apps need to be built before deployment. The build command is:

- npx nx build APP_NAME –configuration=production

The ‘configuration’ flag represents additional configuration parameters that can be specified in the environments folder in each application.

After the build, the application bundle can be found in the dist/APP_NAME folder.

This procedure can be automated using Docker and the repository includes a docker-compose.prod.yml file and app specific Dockerfile-prod files for each application. These can be customized to reflect the new deployment environment.

<a name="api_ref"></a>

## **Api reference**

All backend apps have Swagger. To access the API docs go to APP_URL/api.

<a name="rel_notes"></a>

## **Release notes**

See [VERSIONS.md](VERSIONS.md) for the full story. In short:

- **V1 – First model (2021–2022):** Meedan Check, Publisher, Triage and an analytics dashboard with MySQL. First used in Zambia, then Honduras and Kenya.
- **V2 – Simpler and easier to roll out (2023–2025):** dashboard and database dropped, only Publisher and Triage run. Added file uploads, emails to people who send stories, newsletter, United Wave radio, more languages and AWS / Docker deployment.
- **V3 – Latest, the iVerify Backoffice (2025–now):** iVerify's own web app and database replace Meedan Check. Stories come in from the website, WhatsApp and Messenger, and are checked, reviewed and published to WordPress from the Backoffice.

<a name="support"></a>

## **Governance and Support**

![undp-logo-blue](https://user-images.githubusercontent.com/109564/160651473-6d8daf4d-77fa-41ff-855c-43a0512353b6.svg) With funding, coordination and support from [United Nations Development Programme](https://www.undp.org)

UNDP is responsible for managing the application.

Availability problems, failures of platform components, capacity requirements, performances degradation, database indexing, backup and monitoring are all in the responsibility of UNDP.

UNDP is also responsible for performing the user support.

By performing such support UNDP may require assistance from [UNICC](https://www.unicc.org).
