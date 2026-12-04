import CompanyService from "./company.service.js";
import CompanyRegistrationService from "./companyRegistration.service.js";
class CompanyController {
    async register(req, res, next) {
        try {
            const result = await CompanyRegistrationService.register(req.body);
            return res.status(201).json(result);
        }
        catch (error) {
            return next(error);
        }
    }
    async public(req, res, next) {
        try {
            const company = await CompanyService.getPublicBySlug(req.params.slug);
            res.json({
                success: true,
                data: company,
            });
        }
        catch (error) {
            next(error);
        }
    }
    async workspace(req, res, next) {
        try {
            const workspace = await CompanyService.getWorkspace(req.user.company);
            res.json({
                success: true,
                data: workspace,
            });
        }
        catch (error) {
            next(error);
        }
    }
    async updateProfile(req, res, next) {
        try {
            const workspace = await CompanyService.updateProfile(req.user.company, req.body.profile);
            return res.json({
                success: true,
                data: workspace
            });
        }
        catch (error) {
            return next(error);
        }
    }
    async updateModules(req, res, next) {
        try {
            const workspace = await CompanyService.updateModules(req.user.company, req.body.modules);
            res.json({
                success: true,
                data: workspace,
            });
        }
        catch (error) {
            next(error);
        }
    }
    async updateBranding(req, res, next) {
        try {
            const workspace = await CompanyService.updateBranding(req.user.company, req.body.branding);
            res.json({
                success: true,
                data: workspace,
            });
        }
        catch (error) {
            next(error);
        }
    }
    async securitySettings(req, res, next) {
        try {
            const settings = await CompanyService.getSecuritySettings(req.user.company);
            return res.json({ success: true, data: settings });
        } catch (error) { return next(error); }
    }
    async updateSecuritySettings(req, res, next) {
        try {
            const settings = await CompanyService.updateSecuritySettings(req.user.company, req.body || {});
            return res.json({ success: true, data: settings });
        } catch (error) { return next(error); }
    }
    async updateSignature(req, res, next) {
        try {
            const workspace = await CompanyService.updateSignature(req.user.company, req.body.signature);
            return res.json({
                success: true,
                data: workspace
            });
        }
        catch (error) {
            return next(error);
        }
    }
}
export default new CompanyController();
