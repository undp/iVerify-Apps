# Deploying the back office

Three images make up the back office: `iverify-backoffice-api` (the API, built from `apps/backoffice`),
`iverify-backoffice-web` (the web app) and `iverify-backoffice-triage` (the service the website's tip form and the radio
import talk to, built from `apps/triage`). They are the same images everywhere:

| Where | How it runs | Database | Media |
| --- | --- | --- | --- |
| Test / development | `docker-compose.yml` on an EC2 instance, images pulled from ECR | PostgreSQL in a container (the `db` volume) | a real S3 bucket |
| Production | ECS (Fargate), task definitions in `deploy/ecs/` | a managed PostgreSQL such as RDS (`DATABASE_HOST`) | a real S3 bucket |

Only settings differ between the two. Everything is read from environment variables (the list is in
`deploy/compose.env.example` and in `apps/backoffice/.env.example`).

**What is never public.** `POST /intake-requests` (and `GET /intake-requests/latest`) have no sign-in, because only
triage calls them. Triage reaches the back office inside the private network (`BACKOFFICE_URL`), and the public
entrance must not route that path. `deploy/nginx/edge.conf` is the list of what the outside may reach:

- `/` the web app
- `/graphql`, `/health`
- `/stories/…`, `/settings/stories/…`, `/verdicts/…` (pictures, evidence files, icons)
- `/tipline/…` (Meta's webhook and the files people sent)
- `POST /triage/submit-story` (the website's tip form)

On ECS the same list becomes the listener rules of the load balancer: the first three groups go to the back office and
web target groups, `/triage/submit-story` to triage, and everything else (`/intake-requests` included) gets a fixed 404.

## ECR

One repository for each image: `iverify-backoffice-api`, `iverify-backoffice-web`, `iverify-backoffice-triage`. The workflow
**Build images** (`.github/workflows/build-images.yml`, started by hand) builds the three and pushes them with the tag
you give it. Use a version tag (or the commit) and put that tag in `compose.env` or the task definitions; `latest` is
fine to try things and nothing more.

## Test / development server on EC2

1. An instance with Docker and the compose plugin. Give it an **instance role** that may pull from ECR
   (`AmazonEC2ContainerRegistryReadOnly`) and read and write the media bucket (below). Set the instance metadata
   option **hop limit to 2**, otherwise containers cannot reach the role's credentials. With the role there is no
   need for access keys in the settings.
2. `cp deploy/compose.env.example deploy/compose.env` and fill it in (it is ignored by git). `ECR_REGISTRY`,
   `DATABASE_PASSWORD`, the two `JWT_` secrets, `S3_BUCKET` and `TRIAGE_API_KEY` are required: compose refuses to start
   without them.
3. Log in to ECR, pull and start:

   ```
   aws ecr get-login-password --region <region> | docker login --username AWS --password-stdin <registry>
   docker compose --env-file deploy/compose.env pull
   docker compose --env-file deploy/compose.env up -d
   ```

4. Open the address of the instance (`EDGE_PORT`, 80 by default) and sign in with the bootstrap Admin. The database
   migrations run when the back office starts. For HTTPS, put a load balancer or CloudFront in front of the instance
   and send it to `EDGE_PORT`; set `PUBLIC_URL` to the address people use.

To update: change the tags, `pull`, `up -d`. The database lives in the `db` volume; back it up before big changes
(`docker compose exec postgres pg_dump -U iverify iverify_backoffice > backup.sql`).

## The media bucket

The back office keeps story pictures, evidence files, verdict icons and the default thumbnail in the bucket, through
`S3_BUCKET`, `S3_REGION` and `S3_KEY_PREFIX` (use a prefix such as `cv/` to share one bucket between countries). Triage keeps the
files sent with website tips in the same bucket, under `<prefix>triage/`.

- The role (instance role, or ECS task role) needs `s3:GetObject`, `s3:PutObject` and `s3:DeleteObject` on the bucket's
  objects, and `s3:ListBucket` on the bucket.
- The people who work on intakes open a tip's files by their address, so those files must be readable. New buckets have
  ACLs switched off, so `S3_OBJECT_ACL` is empty by default and reading of `<prefix>triage/*` is allowed in the bucket
  policy instead (this needs the bucket's "block public policy" settings off; the other two blocks stay on):

  ```json
  { "Version": "2012-10-17", "Statement": [{ "Effect": "Allow", "Principal": "*", "Action": "s3:GetObject",
    "Resource": "arn:aws:s3:::<bucket>/<prefix>triage/*" }] }
  ```

  Set `S3_OBJECT_ACL=public-read` only for a bucket that allows ACLs. If the files are served through CloudFront, set
  `S3_PUBLIC_BASE_URL` to its address.
- Story pictures and evidence files are not public: the back office serves them to signed-in users.

## Production on ECS

- **Task definitions**: `deploy/ecs/*.task-definition.json`. Replace the `<…>` values. Secrets come from SSM Parameter
  Store (or Secrets Manager) through `secrets`, never from `environment`. The execution role needs to pull from ECR and
  read those parameters; the back office and triage task roles need the S3 access above.
- **Private address for the back office**: give the back office service a service-discovery name (Cloud Map, for
  example `backoffice.<private-namespace>`) or use an internal load balancer, and set triage's `BACKOFFICE_URL` to it.
  Security groups: the back office accepts port 3336 from the triage and load balancer groups only.
- **Database**: RDS PostgreSQL; set `DATABASE_HOST`, and keep `DATABASE_RUN_MIGRATIONS=true` so a new version brings
  its own migrations.
- **One back office task** is the safe setting for now (`desiredCount` 1): the scheduled jobs (the daily digest, the
  publishing worker and the security log cleanup) run inside the app, and running them in several tasks has not been
  checked.
- **Health checks**: the back office has `/health` (it also checks the database); the web app answers `/`.

Neither the ECR workflow nor the ECS definitions have been run against a real AWS account. The compose stack was run end
to end on a local machine, with a local S3-compatible server in place of the bucket.
