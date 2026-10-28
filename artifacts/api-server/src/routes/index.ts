import { Router, type IRouter } from "express";
import healthRouter from "./health";
import authRouter from "./auth";
import dashboardRouter from "./dashboard";
import usersRouter from "./users";
import departmentsRouter from "./departments";
import coursesRouter from "./courses";
import semestersRouter from "./semesters";
import attendanceRouter from "./attendance";
import marksRouter from "./marks";
import noticesRouter from "./notices";
import leavesRouter from "./leaves";
import timetableRouter from "./timetable";
import examsRouter from "./exams";
import revaluationsRouter from "./revaluations";
import { ensureDb } from "../middlewares/db";

const router: IRouter = Router();

router.use(healthRouter);
router.use(ensureDb);
router.use("/auth", authRouter);
router.use("/dashboard", dashboardRouter);
router.use("/users", usersRouter);
router.use("/departments", departmentsRouter);
router.use("/courses", coursesRouter);
router.get("/my/courses", (req, res, next) => { req.url = "/my"; coursesRouter(req, res, next); });
router.use("/semesters", semestersRouter);
router.use("/attendance", attendanceRouter);
router.use("/marks", marksRouter);
router.use("/notices", noticesRouter);
router.use("/leaves", leavesRouter);
router.use("/timetable", timetableRouter);
router.use("/exams", examsRouter);
router.use("/revaluations", revaluationsRouter);

export default router;
