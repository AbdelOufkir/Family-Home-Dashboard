import { Router, type IRouter } from "express";
import healthRouter from "./health";
import householdRouter from "./household";
import schoolworkRouter from "./schoolwork";
import calendarRouter from "./calendar";

const router: IRouter = Router();

router.use(healthRouter);
router.use(householdRouter);
router.use(schoolworkRouter);
router.use(calendarRouter);

export default router;
