/** @import { ESTree, Rule } from "@oxlint/plugins" */

/** @param {ESTree.MethodDefinition} method */
function ownsMethod(method) {
  if (method.override || method.decorators.length || method.computed)
    return false
  if (method.parent.type !== "ClassBody") return false
  return ownsClass(method.parent.parent)
}

/** @param {ESTree.Node} owner */
function ownsClass(owner) {
  if (owner.type !== "ClassDeclaration" && owner.type !== "ClassExpression")
    return false
  return (
    !owner.superClass && !owner.implements?.length && !owner.decorators.length
  )
}

/** @param {ESTree.Function | ESTree.ArrowFunctionExpression} fn */
function ownsSignature(fn) {
  const { parent } = fn
  if (!fn.body || fn.params.some((param) => param.decorators?.length))
    return false
  if (fn.type === "FunctionDeclaration") return true
  if (parent.type === "MethodDefinition") return ownsMethod(parent)
  return parent.type === "VariableDeclarator" && !parent.id.typeAnnotation
}

/** @param {ESTree.ParamPattern} param */
function isOptional(param) {
  const value = param.type === "TSParameterProperty" ? param.parameter : param
  return value.type === "AssignmentPattern" || value.optional
}

/** @param {ESTree.ParamPattern[]} params */
function needsOptions(params) {
  const positional = params.filter(
    (param) => param.type !== "Identifier" || param.name !== "this",
  )
  if (positional.length > 2) return true
  const [first] = positional
  if (
    positional.length === 1 &&
    first.type === "AssignmentPattern" &&
    first.left.type === "ObjectPattern"
  )
    return false
  return positional.some(isOptional)
}

/** @type {Rule} */
const namedOptions = {
  create(context) {
    /** @param {ESTree.Function | ESTree.ArrowFunctionExpression} fn */
    function check(fn) {
      if (!needsOptions(fn.params) || !ownsSignature(fn)) return
      context.report({
        node: fn.params[0],
        message:
          "Use one destructured options object for optional inputs or more than two arguments. Name its type in TypeScript.",
      })
    }
    return {
      FunctionDeclaration: check,
      FunctionExpression: check,
      ArrowFunctionExpression: check,
    }
  },
}

export default namedOptions
