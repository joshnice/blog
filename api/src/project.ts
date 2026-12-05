import { Hono } from "hono";
import { urlToBucketAndKey } from "@joshnice/helpers";
import { Bindings } from "./types";
import { ProjectsDb } from "@joshnice/types";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { createS3Client } from "./s3";

export const ProjectRoute = new Hono<{ Bindings: Bindings }>();

ProjectRoute.get("/:id", async(ctx) => {
    
    const { id } = ctx.req.param();

    const SQL = `select project_json from projects where id = ?`;

    const projectJson = await ctx.env.DB.prepare(SQL).bind(id).first<ProjectsDb>();

    if (projectJson == null) {
        return ctx.text(`${id} project can not be found`);
    }

    const url = projectJson.project_json; 

    const { bucketName, key } = urlToBucketAndKey(url);

    const command = new GetObjectCommand({
        "Bucket": bucketName,
        "Key": key,   
    });

    const { AWS_S3_ACCESS_KEY, AWS_S3_SECRET_ACCESS_KEY, AWS_S3_REGION } = ctx.env;
    const s3Client = createS3Client(AWS_S3_ACCESS_KEY, AWS_S3_SECRET_ACCESS_KEY, AWS_S3_REGION)

    const signedUrl = await getSignedUrl(s3Client, command, { expiresIn: 60 });
    const response = await fetch(signedUrl);

    if (!response.ok) {
        return ctx.text(`Failed to fetch project content from S3: ${response.status}`, 502);
    }

    const projectContent = await response.text();

    return ctx.json(JSON.parse(projectContent));
});