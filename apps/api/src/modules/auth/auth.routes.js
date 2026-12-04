import express from "express";
import AuthController from "./auth.controller.js";
import authenticate from "./auth.middleware.js";
const router = express.Router();
router.post("/login", AuthController.login);
router.get("/me", authenticate, AuthController.me);
router.patch("/change-password", authenticate, AuthController.changePassword);
router.post("/logout", authenticate, AuthController.logout);
export default router;
