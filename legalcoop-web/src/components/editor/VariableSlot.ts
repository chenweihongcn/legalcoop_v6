import { Node, mergeAttributes } from '@tiptap/core'
import { VueNodeViewRenderer } from '@tiptap/vue-3'
import VariableSlotView from './VariableSlotView.vue'

export interface VariableSlotOptions {
  HTMLAttributes: Record<string, any>
}

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    variableSlot: {
      insertVariable: (attrs: { code: string; label: string; value?: string }) => ReturnType
    }
  }
}

export const VariableSlot = Node.create<VariableSlotOptions>({
  name: 'variableSlot',
  group: 'inline',
  inline: true,
  atom: true,

  addOptions() {
    return { HTMLAttributes: {} }
  },

  addAttributes() {
    return {
      code: { default: '' },
      label: { default: '' },
      value: { default: '' },
      source: { default: '' },
      manuallyEdited: { default: false },
    }
  },

  parseHTML() {
    return [{ tag: 'span[data-variable]' }]
  },

  renderHTML({ HTMLAttributes }) {
    return ['span', mergeAttributes(this.options.HTMLAttributes, HTMLAttributes, {
      'data-variable': HTMLAttributes.code,
      class: 'variable-slot',
    }), `{{${HTMLAttributes.label || HTMLAttributes.code}}}`]
  },

  addNodeView() {
    return VueNodeViewRenderer(VariableSlotView as any)
  },

  addCommands() {
    return {
      insertVariable: (attrs) => ({ chain }) => {
        return chain().insertContent({
          type: String(this.name),
          attrs,
        }).run()
      },
    }
  },
})

export default VariableSlot
