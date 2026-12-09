import connectDB from "../database/mongodb.js";
import Permission from "../modules/auth/permission.model.js";
import Role from "../modules/auth/role.model.js";

async function run() {
    try {
        await connectDB();

        await Permission.updateOne(
            { name: "it-support.view" },
            {
                $set: {
                    name: "it-support.view",
                    module: "it-support",
                    action: "view",
                    description: "Access IT support tickets and troubleshooting guides",
                    isSystem: true,
                },
            },
            { upsert: true },
        );

        const result = await Role.updateMany(
            { code: { $in: ["EMPLOYEE", "IT_STAFF"] }, isActive: true },
            { $addToSet: { permissions: "it-support.view" } },
        );

        console.log("IT support permission is ready.");
        console.log(`Default tenant roles updated: ${result.modifiedCount || 0}`);
        process.exit(0);
    } catch (error) {
        console.error("IT support permission migration failed:", error);
        process.exit(1);
    }
}

run();
