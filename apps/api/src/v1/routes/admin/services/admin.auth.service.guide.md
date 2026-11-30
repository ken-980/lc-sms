requisitionRouter.post(
"/",
authenticate,
async (request, response, next) => {
try {
const user = requireUser(request);
const input = createRequisitionSchema.parse(request.body);

      const context = await resolveDepartmentRequestContext(
        user,
        input.departmentId,
      );

      // The API must decide whether this user may act for this department.
      // Department Staff may create for their own department; Department
      // Heads may create for their own department; Super/System Admin must
      // not create operational requisitions.
      if (!context.membership) {
        throw HttpError.forbidden(
          "You are not authorized to create requisitions for this department",
        );
      }

      if (context.membership.departmentId !== context.departmentId) {
        throw HttpError.forbidden(
          "You may only create requisitions for your own department",
        );
      }

      // Continue with requisition creation.
      response.status(201).json({
        data: {
          message: "Requisition created",
        },
      });
    } catch (error) {
      next(error);
    }

},
);
