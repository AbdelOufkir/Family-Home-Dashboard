import { Router, type IRouter } from "express";
import healthRouter from "./health";
import householdRouter from "./household";
import schoolworkRouter from "./schoolwork";
import calendarRouter from "./calendar";
import { householdScope } from "../middlewares/household";
import pluginsRouter from "./plugins";
import googleRouter from "./google";

const router: IRouter = Router();

router.use(healthRouter);
router.use(householdScope);
router.use(pluginsRouter);
router.use(googleRouter);
router.use(householdRouter);
router.use(schoolworkRouter);
router.use(calendarRouter);

export default router;
