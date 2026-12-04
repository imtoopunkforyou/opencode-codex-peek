import type { Rule } from 'eslint';

const declarations = ':matches(FunctionDeclaration, ClassDeclaration)';
const functionVariable =
  'VariableDeclarator[init.type=/^(ArrowFunctionExpression|FunctionExpression)$/]';
const members = [
  `Program > ${declarations}`,
  `Program > :matches(ExportNamedDeclaration, ExportDefaultDeclaration) > ${declarations}`,
  'Program > ExportDefaultDeclaration > ArrowFunctionExpression',
  `Program > VariableDeclaration > ${functionVariable}`,
  `Program > ExportNamedDeclaration > VariableDeclaration > ${functionVariable}`,
].join(', ');

export const maxModuleMembers: Rule.RuleModule = {
  meta: {
    type: 'suggestion',
    docs: { description: 'Limit top-level functions and classes to 20.' },
    schema: [],
    messages: { tooMany: 'Split this module: {{count}} members exceeds 20.' },
  },
  create(context) {
    let count = 0;
    return {
      [members]() {
        count += 1;
      },
      'Program:exit'(node) {
        if (count > 20) {
          context.report({ node, messageId: 'tooMany', data: { count } });
        }
      },
    };
  },
};
