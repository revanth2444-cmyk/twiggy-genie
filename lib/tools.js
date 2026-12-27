import { z } from 'zod';
import * as commerce from './store.js';

const restaurantSchema=z.object({id:z.string(),name:z.string(),city:z.string(),cuisine:z.string(),description:z.string(),lat:z.number(),lng:z.number(),rating:z.number(),open_hours:z.string(),is_open:z.boolean(),price_band:z.number(),estimated_eta:z.number().optional(),distance_km:z.number().optional()});
const dishSchema=z.object({id:z.string(),restaurant_id:z.string(),name:z.string(),veg_type:z.enum(['veg','egg','nonveg']),jain_friendly:z.boolean(),spice_level:z.number(),allergens:z.array(z.string()),price:z.number(),prep_minutes:z.number(),rating:z.number()});
const addressSchema=z.object({id:z.number().int(),label:z.string(),street:z.string(),city:z.string(),lat:z.number().nullable(),lng:z.number().nullable()});
const cartSchema=z.object({items:z.array(dishSchema.extend({quantity:z.number().int()})),restaurant:restaurantSchema.nullable(),subtotal:z.number(),delivery:z.number(),tax:z.number(),total:z.number(),eta:z.number(),deliveryAddress:addressSchema.nullable().optional(),distanceKm:z.number().optional()});
const previewSchema=cartSchema.extend({confirmationId:z.string(),additionalConfirmation:z.boolean()});
const orderSchema=cartSchema.extend({id:z.number().int(),created:z.number(),status:z.string()});
export const outputs={
  search_restaurants:z.array(restaurantSchema),get_menu:z.array(dishSchema),
  add_to_cart:cartSchema,view_cart:cartSchema,preview_order:previewSchema,
  place_order:orderSchema,track_order:orderSchema,cancel_order:orderSchema
};

export const tools = {
  search_restaurants: {
    description: 'Find open restaurants with matching dishes.',
    schema: z.object({ city:z.string().optional(), cuisine:z.string().optional(), diet:z.enum(['veg','nonveg','jain','eggetarian']).optional(), budget:z.number().positive().optional(), rating:z.number().min(0).max(5).optional(), spice:z.number().min(1).max(5).optional(), maxSpice:z.number().min(0).max(5).optional(), maxEta:z.number().positive().optional(), query:z.string().optional(), dishQuery:z.string().optional(), allergens:z.array(z.string()).optional() }),
    run: args => commerce.search(args)
  },
  get_menu: { description:'Read a restaurant menu, optionally limited to the current dietary profile.', schema:z.object({ restaurantId:z.string(), compatibleOnly:z.boolean().optional() }), run: async a => {
    const dishes=await commerce.menu(a.restaurantId);
    const profile=a.compatibleOnly ? await commerce.profile() : null;
    return profile ? dishes.filter(d=>commerce.compatible(d,profile)) : dishes;
  } },
  add_to_cart: { description:'Add a dish to the local cart.', schema:z.object({ dishId:z.string(), quantity:z.number().int().min(1).max(20) }), run:a => commerce.setQuantity(a.dishId,a.quantity,true) },
  view_cart: { description:'View the local cart and totals.', schema:z.object({}), run:() => commerce.cart() },
  preview_order: { description:'Calculate an order preview.', schema:z.object({}), run:() => commerce.preview() },
  place_order: { description:'Place an order only with the unexpired, single-use confirmationId returned by preview_order. Supplying this ID is the explicit confirmation.', schema:z.object({ confirmationId:z.string().min(20), confirmed:z.boolean().optional(), extra:z.boolean().optional() }), run:a => commerce.place(a.confirmationId,a.confirmed,a.extra) },
  track_order: { description:'Read the current status of an order.', schema:z.object({ orderId:z.number().int() }), run:a => commerce.track(a.orderId) },
  cancel_order: { description:'Cancel an eligible order.', schema:z.object({ orderId:z.number().int() }), run:a => commerce.cancel(a.orderId) }
};
export function callTool(name, args = {}) {
  const tool = tools[name];
  if (!tool) throw Error('Unknown tool');
  return tool.run(tool.schema.parse(args));
}
