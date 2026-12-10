import React from "react";
import { AppContext } from "../AppContext";

const Item = props => {
  const { item, wide, skinny, tall, type, standalone } = props;
  const classes = ["mb-tile", wide && "mb-tile-wide", skinny && "mb-tile-skinny", tall && "mb-tile-tall"].filter(Boolean).join(" ");

  return (
    <AppContext.Consumer>
      {ctx => (
        <div
          key={item.Image}
          className={classes}
          style={{ backgroundImage: `url("${item.Image}")` }}
          onClick={() => standalone ? ctx.openCollection(item, type) : ctx.openContextMenu(item, type)}
        >
          <h5 className="mb-header mb-tile-name">{item.Name}</h5>
        </div>
      )}
    </AppContext.Consumer>
  );
};

const StandaloneItem = props => {
  return (
    <div className="mb-tile-grid">
      <Item {...props} item={props.data} standalone={props.type !== "song"} />
    </div>
  );
};

export { Item, StandaloneItem };
