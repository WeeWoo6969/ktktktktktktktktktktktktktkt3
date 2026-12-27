const express = require("express");
const Joi = require("joi");
const { PrismaClient } = require('@prisma/client');
const { PrismaBetterSqlite3 } = require('@prisma/adapter-better-sqlite3');
const validate = require("../middleware/validate");
const config = require("../config");

const router = express.Router();
const adapter = new PrismaBetterSqlite3({ url: 'file:./dev.db' });
const prisma = new PrismaClient({ adapter });





const idParam = Joi.object({
  id: Joi.number().integer().positive().required(),
});

const pageQuery = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number()
    .integer()
    .min(1)
    .max(config.maxPageSize)
    .default(config.defaultPageSize),
  search: Joi.string().allow("").optional(),
  role: Joi.string().valid("USER", "ADMIN").optional(),
});

const createUser = Joi.object({
  email: Joi.string().email().required(),
  name: Joi.string().min(1).max(100).required(),
  role: Joi.string().valid("USER", "ADMIN").default("USER"),
});

const updateUser = Joi.object({
  email: Joi.string().email().optional(),
  name: Joi.string().min(1).max(100).optional(),
  role: Joi.string().valid("USER", "ADMIN").optional(),
}).min(1);

router.get("/", validate({ query: pageQuery }), async (req, res, next) => {
  try {
    const { page, limit, search, role } = req.query;
    const skip = (page - 1) * limit;
    const where = {};
    if (search) {
      where.OR = [
        { name: { contains: search } },
        { email: { contains: search } },
      ];
    }
    if (role) where.role = role;
    const [total, data] = await prisma.$transaction([
      prisma.user.count({ where }),
      prisma.user.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
        include: { _count: { select: { posts: true } } },
      }),
    ]);
    res.json({
      data,
      meta: {
        total,
        page,
        limit,
        pages: Math.ceil(total / limit) || 0,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get("/:id", validate({ params: idParam }), async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.params.id },
      include: {
        posts: {
          orderBy: { createdAt: "desc" },
          include: { tags: true },
        },
      },
    });
    if (!user) {
      const err = new Error("Пользователь не найден");
      err.status = 404;
      err.code = "USER_NOT_FOUND";
      return next(err);
    }
    res.json({ data: user });
  } catch (err) {
    next(err);
  }
});

router.post("/", validate({ body: createUser }), async (req, res, next) => {
  try {
    const user = await prisma.user.create({ data: req.body });
    res.status(201).json({ data: user });
  } catch (err) {
    next(err);
  }
});

router.patch(
  "/:id",
  validate({ params: idParam, body: updateUser }),
  async (req, res, next) => {
    try {
      const user = await prisma.user.update({
        where: { id: req.params.id },
        data: req.body,
      });
      res.json({ data: user });
    } catch (err) {
      next(err);
    }
  },
);

router.delete("/:id", validate({ params: idParam }), async (req, res, next) => {
  try {
    await prisma.user.delete({ where: { id: req.params.id } });
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

module.exports = router;
