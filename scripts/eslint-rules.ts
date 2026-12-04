import type { Rule } from 'eslint';

const lineDirective = /^\s*eslint-disable-(?:next-)?line(?:\s|$)/u;
const blockDirective =
  /^\s*(?:globals?|exported|eslint|eslint-env|eslint-enable|eslint-disable|eslint-disable-line|eslint-disable-next-line)(?:\s|$)/u;

export const disallowComments: Rule.RuleModule = {
  meta: {
    type: 'problem',
    schema: [],
    messages: { forbidden: 'Comments are forbidden' },
  },
  create(context) {
    return {
      Program() {
        for (const comment of context.sourceCode.getAllComments()) {
          const directive =
            comment.type === 'Line' ? lineDirective : blockDirective;
          if (
            ['Line', 'Block'].includes(comment.type) &&
            !directive.test(comment.value)
          ) {
            context.report({ node: comment, messageId: 'forbidden' });
          }
        }
      },
    };
  },
};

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
