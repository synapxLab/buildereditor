import { registerBlock } from './registry';
import { TextBlock } from './TextBlock';
import { ButtonBlock } from './ButtonBlock';
import { ImageBlock } from './ImageBlock';
import { DividerBlock } from './DividerBlock';
import { SpacerBlock } from './SpacerBlock';

export function registerDefaultBlocks(): void {
  registerBlock(TextBlock);
  registerBlock(ButtonBlock);
  registerBlock(ImageBlock);
  registerBlock(DividerBlock);
  registerBlock(SpacerBlock);
}

export { registerBlock, getBlock, getAllBlocks } from './registry';
export { TextBlock, ButtonBlock, ImageBlock, DividerBlock, SpacerBlock };
